"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { ActionError, runAction } from "@/lib/action";
import { requireUserAction } from "@/lib/dal/context";
import { AiError, groqJson } from "@/lib/ai/groq";
import { takeAiQuota } from "@/lib/ai/quota";
import { CEFR_LEVELS } from "@/features/vocabulary/ai";
import {
  SENTENCE_MAX,
  STRUCTURES_MAX,
  STRUCTURES_MIN,
  STRUCTURES_SAVED_MAX,
  TRANSLATION_SET_SIZE,
  buildGrammarCheckPrompt,
  buildStructuresPrompt,
  buildTranslationCheckPrompt,
  buildTranslationSetPrompt,
  normalizeGrade,
  normalizeStructures,
  normalizeTranslationSet,
  pickSentencePlan,
  type StructureRef,
} from "./ai";
import { findStructure, structuresFor, type GrammarStructure } from "./structures";

const level = z.enum(CEFR_LEVELS);
const explainIn = z.enum(["vi", "en"]).default("vi");
const sentence = z.string().trim().min(3, "Write a sentence first").max(SENTENCE_MAX, `Keep it under ${SENTENCE_MAX} characters`);

const CHECKS_PER_HOUR = 60;
const SETS_PER_HOUR = 20;
const STRUCTURE_GENERATIONS_PER_HOUR = 20;

/** A built-in structure, one the learner generated with AI, or the learner's own typed pattern. */
async function resolveStructure(userId: string, structureId: string | null | undefined, custom: string | null | undefined): Promise<StructureRef | null> {
  const s = findStructure(structureId);
  if (s) return { name: s.name, formula: s.formula };
  if (structureId) {
    const saved = await db.practiceStructure.findFirst({ where: { id: structureId, userId }, select: { name: true, formula: true } });
    if (saved) return saved;
  }
  const c = custom?.trim();
  return c ? { name: c.slice(0, 80), formula: c.slice(0, 160) } : null;
}

async function ask(prompt: { system: string; user: string }, opts: { maxTokens: number; temperature: number; reasoning?: "low" | "medium" }) {
  try {
    return await groqJson(
      [
        { role: "system", content: prompt.system },
        { role: "user", content: prompt.user },
      ],
      opts,
    );
  } catch (e) {
    if (e instanceof AiError) throw new ActionError(e.message);
    throw e;
  }
}

const grammarSchema = z.object({
  level,
  structureId: z.string().max(60).optional().nullable(),
  customStructure: z.string().trim().max(160).optional().nullable(),
  sentence,
  explainIn,
});

/** Grade a sentence the learner wrote with a chosen grammar structure. */
export async function checkGrammarSentenceAction(input: z.input<typeof grammarSchema>) {
  return runAction(async () => {
    const user = await requireUserAction();
    const data = grammarSchema.parse(input);
    const structure = await resolveStructure(user.id, data.structureId, data.customStructure);
    if (!structure) throw new ActionError("Choose a structure first.");
    takeAiQuota("practice-check", user.id, CHECKS_PER_HOUR, "sentence checks");
    const raw = await ask(buildGrammarCheckPrompt(data.level, structure, data.sentence, data.explainIn), { maxTokens: 2500, temperature: 0.2 });
    const grade = normalizeGrade(raw, data.sentence, "grammar");
    if (!grade) throw new ActionError("The AI couldn't grade that one. Please try again.");
    return grade;
  });
}

const setSchema = z.object({
  level,
  topic: z.string().trim().max(80).optional().nullable(),
  structureId: z.string().max(60).optional().nullable(),
  avoid: z.array(z.string().max(300)).max(60).optional(),
});

/** A fresh batch of Vietnamese sentences (with reference translations) at the chosen level. */
export async function generateTranslationSetAction(input: z.input<typeof setSchema>) {
  return runAction(async () => {
    const user = await requireUserAction();
    const data = setSchema.parse(input);
    takeAiQuota("practice-set", user.id, SETS_PER_HOUR, "translation sets");
    const structure = await resolveStructure(user.id, data.structureId, null);
    const avoid = data.avoid ?? [];
    const ask_n = TRANSLATION_SET_SIZE + 2; // a couple spare in case some repeat earlier sentences
    const plan = pickSentencePlan(data.level, ask_n);
    const raw = await ask(buildTranslationSetPrompt(data.level, ask_n, data.topic || null, structure, avoid.slice(-40), plan), {
      maxTokens: 6000,
      temperature: 0.8,
      reasoning: "medium", // a little more thought gives natural Vietnamese and exact translations
    });
    const items = normalizeTranslationSet(raw, TRANSLATION_SET_SIZE, avoid);
    if (items.length < 2) throw new ActionError("The AI returned too few sentences. Please try again.");
    return items;
  });
}

const translationSchema = z.object({
  level,
  vi: z.string().trim().min(1).max(300),
  reference: z.string().trim().max(300).optional().nullable(),
  answer: sentence,
  explainIn,
});

/** Grade the learner's English translation of a Vietnamese sentence. */
export async function checkTranslationAction(input: z.input<typeof translationSchema>) {
  return runAction(async () => {
    const user = await requireUserAction();
    const data = translationSchema.parse(input);
    takeAiQuota("practice-check", user.id, CHECKS_PER_HOUR, "sentence checks");
    const raw = await ask(buildTranslationCheckPrompt(data.level, data.vi, data.reference ?? "", data.answer, data.explainIn), {
      maxTokens: 2500,
      temperature: 0.2,
    });
    const grade = normalizeGrade(raw, data.answer, "translation", data.reference ?? "", data.explainIn);
    if (!grade) throw new ActionError("The AI couldn't grade that one. Please try again.");
    return grade;
  });
}

const structuresSchema = z.object({
  level,
  count: z.coerce.number().int().min(STRUCTURES_MIN).max(STRUCTURES_MAX),
  focus: z.string().trim().max(80).optional().nullable(),
});

/** Ask the AI for 1–10 more structures at this level (different from the ones the learner has) and save them. */
export async function generateStructuresAction(input: z.input<typeof structuresSchema>) {
  return runAction(async () => {
    const user = await requireUserAction();
    const data = structuresSchema.parse(input);
    const saved = await db.practiceStructure.findMany({ where: { userId: user.id, level: data.level }, select: { name: true } });
    if (saved.length + data.count > STRUCTURES_SAVED_MAX)
      throw new ActionError(`You can keep up to ${STRUCTURES_SAVED_MAX} extra structures per level. Remove some first.`);
    takeAiQuota("practice-structures", user.id, STRUCTURE_GENERATIONS_PER_HOUR, "structure generations");
    // Skip what the learner already has here and what earlier levels cover.
    const upTo = CEFR_LEVELS.slice(0, CEFR_LEVELS.indexOf(data.level) + 1);
    const known = [...upTo.flatMap((l) => structuresFor(l).map((s) => s.name)), ...saved.map((s) => s.name)];
    const raw = await ask(buildStructuresPrompt(data.level, data.count + 2, data.focus || null, known), { maxTokens: 3000, temperature: 0.8 });
    const items = normalizeStructures(raw, data.count, known);
    if (!items.length) throw new ActionError("The AI didn't find new structures. Try again or change the focus.");
    const created: GrammarStructure[] = [];
    for (const it of items) {
      const row = await db.practiceStructure.create({ data: { userId: user.id, level: data.level, ...it } });
      created.push({ id: row.id, level: data.level, name: row.name, formula: row.formula, example: row.example, vi: row.vi, custom: true });
    }
    revalidatePath("/practice/writing");
    return created;
  });
}

/** Remove one of the learner's AI-generated structures. */
export async function deleteStructureAction(id: string) {
  return runAction(async () => {
    const user = await requireUserAction();
    const { count } = await db.practiceStructure.deleteMany({ where: { id: String(id), userId: user.id } });
    if (!count) throw new ActionError("Structure not found.");
    revalidatePath("/practice/writing");
  }, "Structure removed.");
}
