"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { ActionError, runAction } from "@/lib/action";
import { getLearningContext, requireUserAction } from "@/lib/dal/context";
import { DIFFICULTIES, REVIEW_RATINGS, isOneOf } from "@/lib/constants";
import { dateKeyToInstant, shiftDateKey, todayKey } from "@/lib/dates";
import { DEFAULT_EASE, schedule } from "./sm2";
import { parseVocabularyCsv } from "./csv";

const optText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => (v ? v : null));

const listText = (max: number) =>
  optText(max).transform((v) =>
    v
      ? v
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
          .join(", ") || null
      : null,
  );

const vocabSchema = z.object({
  word: z.string().trim().min(1, "Enter a word or phrase").max(120),
  pronunciation: optText(120),
  partOfSpeech: optText(40),
  definition: optText(1000),
  vietnameseMeaning: optText(500),
  example: optText(1000),
  synonyms: listText(500),
  antonyms: listText(500),
  tags: listText(300),
  difficulty: z.enum(DIFFICULTIES).default("MEDIUM"),
  notes: optText(2000),
  levelId: z.string().uuid().optional().nullable(),
  collectionIds: z.array(z.string().uuid()).max(50).default([]),
});
export type VocabularyInput = z.input<typeof vocabSchema>;

function revalidateVocab() {
  revalidatePath("/vocabulary");
  revalidatePath("/spaced-repetition");
  revalidatePath("/dashboard");
}

/** Level must be one the user is enrolled in; null/undefined falls back to the current level. */
async function resolveLevel(userId: string, levelId: string | null | undefined) {
  if (levelId) {
    const e = await db.userLevelEnrollment.findFirst({ where: { userId, levelId, status: { not: "REVOKED" } } });
    if (!e) throw new ActionError("You are not enrolled in that level.");
    return levelId;
  }
  const ctx = await getLearningContext();
  return ctx.enrollment?.levelId ?? null;
}

async function ownedCollectionIds(userId: string, ids: string[]) {
  if (!ids.length) return [];
  const rows = await db.vocabularyCollection.findMany({ where: { userId, id: { in: ids } }, select: { id: true } });
  if (rows.length !== new Set(ids).size) throw new ActionError("Collection not found.");
  return rows.map((r) => r.id);
}

export async function createVocabularyAction(input: VocabularyInput) {
  return runAction(async () => {
    const user = await requireUserAction();
    const { collectionIds, levelId, ...data } = vocabSchema.parse(input);
    const level = await resolveLevel(user.id, levelId);
    const cols = await ownedCollectionIds(user.id, collectionIds);
    const dup = await db.vocabularyItem.findFirst({ where: { userId: user.id, levelId: level, deletedAt: null, word: data.word } });
    if (dup) throw new ActionError(`"${data.word}" is already in your list for this level.`);
    const item = await db.vocabularyItem.create({
      data: { ...data, userId: user.id, levelId: level, collections: { create: cols.map((collectionId) => ({ collectionId })) } },
    });
    revalidateVocab();
    return item.id;
  }, "Word added.");
}

export async function updateVocabularyAction(id: string, input: VocabularyInput) {
  return runAction(async () => {
    const user = await requireUserAction();
    const existing = await db.vocabularyItem.findFirst({ where: { id, userId: user.id, deletedAt: null } });
    if (!existing) throw new ActionError("Word not found.");
    const { collectionIds, levelId, ...data } = vocabSchema.parse(input);
    const level = levelId === undefined || levelId === existing.levelId ? existing.levelId : await resolveLevel(user.id, levelId);
    const cols = await ownedCollectionIds(user.id, collectionIds);
    await db.$transaction([
      db.vocabularyItem.update({ where: { id }, data: { ...data, levelId: level } }),
      db.vocabularyCollectionItem.deleteMany({ where: { vocabularyId: id } }),
      db.vocabularyCollectionItem.createMany({ data: cols.map((collectionId) => ({ collectionId, vocabularyId: id })) }),
    ]);
    revalidateVocab();
  }, "Word saved.");
}

export async function deleteVocabularyAction(id: string) {
  return runAction(async () => {
    const user = await requireUserAction();
    const res = await db.vocabularyItem.updateMany({ where: { id, userId: user.id, deletedAt: null }, data: { deletedAt: new Date() } });
    if (!res.count) throw new ActionError("Word not found.");
    await db.vocabularyCollectionItem.deleteMany({ where: { vocabularyId: id } });
    revalidateVocab();
  }, "Word deleted.");
}

/** Reset SM-2 progress so the word is studied as new again. */
export async function resetVocabularyProgressAction(id: string) {
  return runAction(async () => {
    const user = await requireUserAction();
    const res = await db.vocabularyItem.updateMany({
      where: { id, userId: user.id, deletedAt: null },
      data: { easeFactor: DEFAULT_EASE, intervalDays: 0, repetitions: 0, lapses: 0, lastReviewedAt: null, nextReviewAt: null },
    });
    if (!res.count) throw new ActionError("Word not found.");
    revalidateVocab();
  }, "Review progress reset.");
}

// ── Collections ─────────────────────────────────────────────

const collectionSchema = z.object({ name: z.string().trim().min(1, "Name the collection").max(80), description: optText(300) });

export async function createCollectionAction(input: z.input<typeof collectionSchema>) {
  return runAction(async () => {
    const user = await requireUserAction();
    const data = collectionSchema.parse(input);
    const c = await db.vocabularyCollection.create({ data: { ...data, userId: user.id } });
    revalidateVocab();
    revalidatePath("/sheet");
    return c.id;
  }, "Collection created.");
}

export async function updateCollectionAction(id: string, input: z.input<typeof collectionSchema>) {
  return runAction(async () => {
    const user = await requireUserAction();
    const data = collectionSchema.parse(input);
    const col = await db.vocabularyCollection.findFirst({ where: { id, userId: user.id } });
    if (!col) throw new ActionError("Collection not found.");
    if (col.assignmentId) throw new ActionError("Your teacher manages this list.");
    await db.vocabularyCollection.update({ where: { id: col.id }, data });
    revalidateVocab();
    revalidatePath("/sheet");
  }, "Collection saved.");
}

export async function deleteCollectionAction(id: string) {
  return runAction(async () => {
    const user = await requireUserAction();
    const col = await db.vocabularyCollection.findFirst({ where: { id, userId: user.id } });
    if (!col) throw new ActionError("Collection not found.");
    if (col.assignmentId) throw new ActionError("Your teacher assigned this list, so it can't be deleted.");
    await db.vocabularyCollection.delete({ where: { id: col.id } });
    revalidateVocab();
    revalidatePath("/sheet");
  }, "Collection deleted. Its words were kept.");
}

/** Add many words (e.g. the current filtered list) to a collection. */
export async function addToCollectionAction(collectionId: string, vocabularyIds: string[]) {
  return runAction(async () => {
    const user = await requireUserAction();
    const ids = z.array(z.string().uuid()).max(5000).parse(vocabularyIds);
    await ownedCollectionIds(user.id, [collectionId]);
    const owned = await db.vocabularyItem.findMany({ where: { userId: user.id, deletedAt: null, id: { in: ids } }, select: { id: true } });
    const existing = await db.vocabularyCollectionItem.findMany({ where: { collectionId, vocabularyId: { in: owned.map((o) => o.id) } }, select: { vocabularyId: true } });
    const have = new Set(existing.map((e) => e.vocabularyId));
    const toAdd = owned.filter((o) => !have.has(o.id));
    if (toAdd.length) await db.vocabularyCollectionItem.createMany({ data: toAdd.map((o) => ({ collectionId, vocabularyId: o.id })) });
    revalidateVocab();
    return toAdd.length;
  });
}

export async function removeFromCollectionAction(collectionId: string, vocabularyId: string) {
  return runAction(async () => {
    const user = await requireUserAction();
    await ownedCollectionIds(user.id, [collectionId]);
    const col = await db.vocabularyCollection.findUnique({ where: { id: collectionId }, select: { assignmentId: true } });
    if (col?.assignmentId) throw new ActionError("Words in your teacher's list can't be removed from it.");
    await db.vocabularyCollectionItem.deleteMany({ where: { collectionId, vocabularyId, vocabulary: { userId: user.id } } });
    revalidateVocab();
  }, "Removed from collection.");
}

// ── Import ──────────────────────────────────────────────────

export async function importVocabularyAction(input: { csv: string; levelId?: string | null; collectionId?: string | null }) {
  return runAction(async () => {
    const user = await requireUserAction();
    const csv = z.string().max(2_000_000, "File is too large (max 2 MB)").parse(input.csv);
    const level = await resolveLevel(user.id, input.levelId ?? null);
    const collection = input.collectionId ? (await ownedCollectionIds(user.id, [input.collectionId]))[0]! : null;
    const rows = parseVocabularyCsv(csv);
    if (!rows.length) throw new ActionError("No rows found. Check the CSV format.");
    if (rows.length > 5000) throw new ActionError("Import at most 5,000 words at a time.");

    const existing = await db.vocabularyItem.findMany({ where: { userId: user.id, levelId: level, deletedAt: null }, select: { word: true } });
    const seen = new Set(existing.map((e) => e.word.toLowerCase()));
    let created = 0;
    let skipped = 0;
    let invalid = 0;
    const createdIds: string[] = [];
    for (const row of rows) {
      const parsed = vocabSchema.safeParse({
        ...row,
        difficulty: isOneOf(DIFFICULTIES, row.difficulty?.toUpperCase()) ? row.difficulty!.toUpperCase() : "MEDIUM",
      });
      if (!parsed.success) {
        invalid++;
        continue;
      }
      const key = parsed.data.word.toLowerCase();
      if (seen.has(key)) {
        skipped++;
        continue;
      }
      seen.add(key);
      const { collectionIds: _c, levelId: _l, ...data } = parsed.data;
      void _c;
      void _l;
      const item = await db.vocabularyItem.create({ data: { ...data, userId: user.id, levelId: level } });
      createdIds.push(item.id);
      created++;
    }
    if (collection && createdIds.length) {
      await db.vocabularyCollectionItem.createMany({ data: createdIds.map((vocabularyId) => ({ collectionId: collection, vocabularyId })) });
    }
    revalidateVocab();
    return { created, skipped, invalid };
  });
}

// ── SM-2 review ─────────────────────────────────────────────

export async function reviewVocabularyAction(input: { vocabularyId: string; rating: string }) {
  return runAction(async () => {
    const user = await requireUserAction();
    const data = z.object({ vocabularyId: z.string().uuid(), rating: z.enum(REVIEW_RATINGS) }).parse(input);
    const item = await db.vocabularyItem.findFirst({ where: { id: data.vocabularyId, userId: user.id, deletedAt: null } });
    if (!item) throw new ActionError("Word not found.");
    const settings = await db.userSettings.findUnique({ where: { userId: user.id } });
    const tz = settings?.timezone ?? "UTC";
    // Always schedule from the server-side state; never trust client-computed intervals.
    const next = schedule(item, data.rating);
    const today = todayKey(tz);
    const now = new Date();
    const nextReviewAt = dateKeyToInstant(shiftDateKey(today, next.intervalDays), tz, "00:00");
    await db.$transaction([
      db.vocabularyItem.update({ where: { id: item.id }, data: { ...next, lastReviewedAt: now, nextReviewAt } }),
      db.vocabularyReview.create({
        data: {
          userId: user.id,
          vocabularyId: item.id,
          rating: data.rating,
          intervalBefore: item.intervalDays,
          intervalAfter: next.intervalDays,
          easeBefore: item.easeFactor,
          easeAfter: next.easeFactor,
          reviewedAt: now,
          localDate: today,
        },
      }),
    ]);
    revalidatePath("/spaced-repetition");
    revalidatePath("/dashboard");
    return { ...next, nextReviewAt: nextReviewAt.toISOString() };
  });
}

// ── AI-generated words ──────────────────────────────────────

const generatedWordSchema = z.object({
  word: z.string().trim().min(1).max(120),
  pronunciation: optText(120),
  partOfSpeech: optText(40),
  vietnameseMeaning: optText(500),
  definition: optText(1000),
  example: optText(1000),
});

const saveGeneratedSchema = z.object({
  levelId: z.string().uuid().optional().nullable(),
  topic: z.string().trim().min(1).max(80),
  difficulty: z.enum(DIFFICULTIES).default("MEDIUM"),
  words: z.array(generatedWordSchema).min(1, "Pick at least one word").max(40),
  // Also group the new words in a collection with this name (created if needed).
  collectionName: optText(80),
});
export type SaveGeneratedInput = z.input<typeof saveGeneratedSchema>;

/** Save the words the user kept from an AI-generated list. Words already in the level are skipped. */
export async function saveGeneratedWordsAction(input: SaveGeneratedInput) {
  return runAction(async () => {
    const user = await requireUserAction();
    const data = saveGeneratedSchema.parse(input);
    const level = await resolveLevel(user.id, data.levelId);
    const tag = data.topic.toLowerCase().replace(/,/g, " ").slice(0, 40);

    let collectionId: string | null = null;
    if (data.collectionName) {
      const existing = await db.vocabularyCollection.findFirst({ where: { userId: user.id, name: data.collectionName, assignmentId: null } });
      collectionId = existing?.id ?? (await db.vocabularyCollection.create({ data: { userId: user.id, name: data.collectionName, description: `Generated with AI · ${data.topic}` } })).id;
    }

    const have = await db.vocabularyItem.findMany({ where: { userId: user.id, levelId: level, deletedAt: null }, select: { word: true } });
    const seen = new Set(have.map((h) => h.word.toLowerCase()));
    let added = 0;
    for (const w of data.words) {
      if (seen.has(w.word.toLowerCase())) continue;
      seen.add(w.word.toLowerCase());
      await db.vocabularyItem.create({
        data: {
          ...w,
          userId: user.id,
          levelId: level,
          difficulty: data.difficulty,
          tags: `${tag}, ai`,
          collections: collectionId ? { create: { collectionId } } : undefined,
        },
      });
      added++;
    }
    revalidateVocab();
    return { added, skipped: data.words.length - added };
  });
}
