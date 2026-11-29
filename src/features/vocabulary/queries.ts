import "server-only";
import { db } from "@/lib/db";
import { dateKeyToInstant, shiftDateKey, todayKey } from "@/lib/dates";
import { MASTERED_INTERVAL } from "./sm2";

/** Scope helper: a specific level, or all of the user's words when levelId is undefined/null. */
function levelWhere(levelId?: string | null) {
  return levelId ? { levelId } : {};
}

/** Dashboard summary: total words, due now (incl. overdue), mastered, added in the last 7 days. */
export async function getVocabularyStats(userId: string, levelId?: string | null) {
  const base = { userId, deletedAt: null, ...levelWhere(levelId) };
  const [total, due, mastered, learnedThisWeek] = await Promise.all([
    db.vocabularyItem.count({ where: base }),
    db.vocabularyItem.count({ where: { ...base, nextReviewAt: { lte: new Date() } } }),
    db.vocabularyItem.count({ where: { ...base, intervalDays: { gte: MASTERED_INTERVAL } } }),
    db.vocabularyItem.count({ where: { ...base, createdAt: { gte: new Date(Date.now() - 7 * 86_400_000) } } }),
  ]);
  return { total, due, mastered, learnedThisWeek };
}

/** Levels the user may file vocabulary under (their non-revoked enrollments). */
export async function getUserVocabularyLevels(userId: string) {
  const enrollments = await db.userLevelEnrollment.findMany({
    where: { userId, status: { not: "REVOKED" } },
    include: { level: { select: { id: true, code: true, name: true, displayOrder: true } } },
  });
  return enrollments.map((e) => e.level).sort((a, b) => a.displayOrder - b.displayOrder);
}

export async function listVocabulary(userId: string) {
  const items = await db.vocabularyItem.findMany({
    where: { userId, deletedAt: null },
    include: { collections: { select: { collectionId: true } } },
    orderBy: { createdAt: "desc" },
  });
  return items.map((v) => ({
    id: v.id,
    word: v.word,
    pronunciation: v.pronunciation,
    partOfSpeech: v.partOfSpeech,
    definition: v.definition,
    vietnameseMeaning: v.vietnameseMeaning,
    example: v.example,
    synonyms: v.synonyms,
    antonyms: v.antonyms,
    tags: v.tags,
    difficulty: v.difficulty,
    notes: v.notes,
    levelId: v.levelId,
    easeFactor: v.easeFactor,
    intervalDays: v.intervalDays,
    repetitions: v.repetitions,
    lapses: v.lapses,
    lastReviewedAt: v.lastReviewedAt?.toISOString() ?? null,
    nextReviewAt: v.nextReviewAt?.toISOString() ?? null,
    createdAt: v.createdAt.toISOString(),
    collectionIds: v.collections.map((c) => c.collectionId),
  }));
}
export type VocabularyListItem = Awaited<ReturnType<typeof listVocabulary>>[number];

export async function listCollections(userId: string) {
  const rows = await db.vocabularyCollection.findMany({
    where: { userId },
    include: {
      _count: { select: { items: true } },
      assignment: { select: { dueDate: true, classroom: { select: { name: true, teacher: { select: { email: true, profile: { select: { fullName: true } } } } } } } },
    },
    orderBy: { name: "asc" },
  });
  return rows
    .map((c) => ({
      id: c.id,
      name: c.name,
      description: c.description,
      count: c._count.items,
      // A vocabulary list the learner's teacher assigned to their class.
      assigned: c.assignment
        ? {
            className: c.assignment.classroom.name,
            teacher: c.assignment.classroom.teacher.profile?.fullName ?? c.assignment.classroom.teacher.email,
            dueDate: c.assignment.dueDate,
          }
        : null,
    }))
    .sort((a, b) => Number(!!b.assigned) - Number(!!a.assigned));
}
export type CollectionListItem = Awaited<ReturnType<typeof listCollections>>[number];

/** Everything the spaced-repetition review page needs, bucketed by schedule. */
export async function getReviewData(userId: string, timezone: string, levelId: string | null) {
  const today = todayKey(timezone);
  const startOfToday = dateKeyToInstant(today, timezone, "00:00");
  const in7 = dateKeyToInstant(shiftDateKey(today, 8), timezone, "00:00");
  const scope = { userId, deletedAt: null, ...(levelId ? { OR: [{ levelId }, { levelId: null }] } : {}) };

  const [items, reviewsToday, history] = await Promise.all([
    db.vocabularyItem.findMany({ where: scope, orderBy: [{ nextReviewAt: "asc" }, { createdAt: "asc" }] }),
    db.vocabularyReview.findMany({ where: { userId, localDate: today }, select: { vocabularyId: true, rating: true } }),
    db.vocabularyReview.findMany({
      where: { userId },
      orderBy: { reviewedAt: "desc" },
      take: 30,
      include: { vocabulary: { select: { word: true } } },
    }),
  ]);
  const now = new Date();
  const serial = items.map((v) => ({
    id: v.id,
    word: v.word,
    pronunciation: v.pronunciation,
    partOfSpeech: v.partOfSpeech,
    definition: v.definition,
    vietnameseMeaning: v.vietnameseMeaning,
    example: v.example,
    easeFactor: v.easeFactor,
    intervalDays: v.intervalDays,
    repetitions: v.repetitions,
    lapses: v.lapses,
    nextReviewAt: v.nextReviewAt?.toISOString() ?? null,
    lastReviewedAt: v.lastReviewedAt?.toISOString() ?? null,
  }));
  const byId = new Map(items.map((v) => [v.id, v]));
  const overdue = serial.filter((v) => v.nextReviewAt && byId.get(v.id)!.nextReviewAt! < startOfToday);
  const dueToday = serial.filter((v) => {
    const at = byId.get(v.id)!.nextReviewAt;
    return at && at >= startOfToday && at <= now;
  });
  const upcoming = serial.filter((v) => {
    const at = byId.get(v.id)!.nextReviewAt;
    return at && at > now && at < in7;
  });
  const fresh = serial.filter((v) => !v.nextReviewAt);
  const mastered = serial.filter((v) => v.intervalDays >= MASTERED_INTERVAL);
  const completedToday = new Set(reviewsToday.map((r) => r.vocabularyId)).size;
  return {
    today,
    overdue,
    dueToday,
    upcoming,
    fresh,
    mastered,
    completedToday,
    reviewsToday: reviewsToday.length,
    total: serial.length,
    history: history.map((h) => ({
      id: h.id,
      word: h.vocabulary.word,
      rating: h.rating,
      intervalAfter: h.intervalAfter,
      reviewedAt: h.reviewedAt.toISOString(),
    })),
  };
}
export type ReviewData = Awaited<ReturnType<typeof getReviewData>>;
export type ReviewCard = ReviewData["overdue"][number];
