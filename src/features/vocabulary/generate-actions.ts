"use server";

import { z } from "zod";
import { db } from "@/lib/db";
import { ActionError, runAction } from "@/lib/action";
import { requireUserAction } from "@/lib/dal/context";
import { AiError, groqJson } from "@/lib/ai/groq";
import { AI_MAX_WORDS, AI_MIN_WORDS, CEFR_LEVELS, buildVocabularyPrompt, normalizeGeneratedWords, type GeneratedWord } from "./ai";

const generateSchema = z.object({
  topic: z.string().trim().min(2, "Enter a topic").max(80, "Keep the topic under 80 characters"),
  level: z.enum(CEFR_LEVELS),
  count: z.coerce.number().int().min(AI_MIN_WORDS, `At least ${AI_MIN_WORDS} words`).max(AI_MAX_WORDS, `At most ${AI_MAX_WORDS} words`),
  // Learner: skip words already in this level of their list.
  levelId: z.string().uuid().optional().nullable(),
});
export type GenerateVocabularyInput = z.input<typeof generateSchema>;

// Free-tier friendly: a few generations per user per hour (per server instance).
const WINDOW_MS = 60 * 60 * 1000;
const MAX_PER_WINDOW = 20;
const usage = new Map<string, number[]>();
function takeQuota(userId: string) {
  const now = Date.now();
  const recent = (usage.get(userId) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= MAX_PER_WINDOW) {
    const mins = Math.ceil((WINDOW_MS - (now - recent[0]!)) / 60_000);
    throw new ActionError(`You've generated ${MAX_PER_WINDOW} lists this hour. Try again in ${mins} min.`);
  }
  recent.push(now);
  usage.set(userId, recent);
}

/** Ask Groq for `count` words about `topic` at a CEFR level. Nothing is saved yet: the user reviews them first. */
export async function generateVocabularyAction(input: GenerateVocabularyInput) {
  return runAction(async () => {
    const user = await requireUserAction();
    const data = generateSchema.parse(input);
    takeQuota(user.id);

    const existing = data.levelId
      ? (await db.vocabularyItem.findMany({ where: { userId: user.id, levelId: data.levelId, deletedAt: null }, select: { word: true }, orderBy: { createdAt: "desc" }, take: 400 })).map((v) => v.word)
      : [];
    // Ask for a few extra so duplicates can be dropped; if the list still comes up short, top it up once.
    let words: GeneratedWord[] = [];
    try {
      for (let attempt = 0; attempt < 2 && words.length < data.count; attempt++) {
        const need = data.count - words.length;
        const known = [...words.map((w) => w.word), ...existing];
        const ask = Math.min(AI_MAX_WORDS + 5, need + 4);
        const { system, user: prompt } = buildVocabularyPrompt(data.topic, data.level, ask, known.slice(0, 150));
        const raw = await groqJson(
          [
            { role: "system", content: system },
            { role: "user", content: prompt },
          ],
          { maxTokens: 7000, temperature: attempt ? 0.9 : 0.7 },
        );
        words = [...words, ...normalizeGeneratedWords(raw, need, known)];
      }
    } catch (e) {
      if (e instanceof AiError && !words.length) throw new ActionError(e.message);
      if (!(e instanceof AiError)) throw e;
    }
    if (words.length < Math.min(5, data.count)) throw new ActionError("The AI returned too few usable words. Try again or rephrase the topic.");
    return { words, topic: data.topic, level: data.level };
  });
}
