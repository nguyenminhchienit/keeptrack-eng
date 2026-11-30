import type { ClassAssignment } from "@prisma/client";
import { db } from "@/lib/db";

/**
 * Class assignments are fanned out: every member of the class gets their own copy
 * (HomeworkTask / Book / VocabularyCollection with its words) linked by `assignmentId`.
 * The copy lives in the learner's usual Homework / My Books / Vocabulary pages and the
 * learner's progress on it stays theirs. No "server-only" import so seed scripts can use it.
 */

export const ASSIGNMENT_KINDS = ["HOMEWORK", "BOOK", "VOCABULARY"] as const;
export type AssignmentKind = (typeof ASSIGNMENT_KINDS)[number];

export interface AssignmentWord {
  word: string;
  meaning: string | null;
  example: string | null;
  // Filled when the list was generated with AI.
  pronunciation?: string | null;
  partOfSpeech?: string | null;
  definition?: string | null;
}

/** Keep IPA / part of speech / definition for words that survive a text edit of the list. */
export function mergeWordDetails(next: AssignmentWord[], previous: AssignmentWord[]): AssignmentWord[] {
  const prev = new Map(previous.map((w) => [w.word.toLowerCase(), w]));
  return next.map((w) => {
    const p = prev.get(w.word.toLowerCase());
    return p ? { ...w, pronunciation: p.pronunciation ?? null, partOfSpeech: p.partOfSpeech ?? null, definition: p.definition ?? null } : w;
  });
}

export function parseWords(json: string | null | undefined): AssignmentWord[] {
  if (!json) return [];
  try {
    const v = JSON.parse(json);
    return Array.isArray(v) ? v.filter((w) => w && typeof w.word === "string") : [];
  } catch {
    return [];
  }
}

/**
 * One word per line: `word - meaning - example`. Also accepts tab, "|", " — " or ":" as separators.
 * Duplicate words (case-insensitive) are dropped.
 */
export function parseWordList(text: string): AssignmentWord[] {
  const out: AssignmentWord[] = [];
  const seen = new Set<string>();
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const parts = line
      .split(/\t|\s*\|\s*|\s+[-–—]\s+|\s*:\s+/)
      .map((p) => p.trim())
      .filter(Boolean);
    const word = (parts[0] ?? "").slice(0, 120);
    if (!word || seen.has(word.toLowerCase())) continue;
    seen.add(word.toLowerCase());
    out.push({ word, meaning: parts[1]?.slice(0, 500) ?? null, example: parts.slice(2).join(" — ").slice(0, 1000) || null });
  }
  return out;
}

/** Members of the class with active access to the class level (their copy needs that enrollment). */
async function recipients(classroomId: string, levelId: string, onlyUserIds?: string[]) {
  const members = await db.classroomMember.findMany({
    where: { classroomId, ...(onlyUserIds ? { userId: { in: onlyUserIds } } : {}), user: { isActive: true, role: "USER" } },
    select: { userId: true },
  });
  if (!members.length) return [];
  const enrollments = await db.userLevelEnrollment.findMany({
    where: { levelId, userId: { in: members.map((m) => m.userId) }, status: { not: "REVOKED" } },
    select: { id: true, userId: true },
  });
  return enrollments;
}

async function addWordsToCollection(userId: string, levelId: string, collectionId: string, words: AssignmentWord[]) {
  for (const w of words) {
    let item = await db.vocabularyItem.findFirst({ where: { userId, levelId, deletedAt: null, word: w.word } });
    if (!item) {
      item = await db.vocabularyItem.create({
        data: {
          userId,
          levelId,
          word: w.word,
          vietnameseMeaning: w.meaning,
          example: w.example,
          pronunciation: w.pronunciation ?? null,
          partOfSpeech: w.partOfSpeech ?? null,
          definition: w.definition ?? null,
        },
      });
    }
    await db.vocabularyCollectionItem.upsert({
      where: { collectionId_vocabularyId: { collectionId, vocabularyId: item.id } },
      create: { collectionId, vocabularyId: item.id },
      update: {},
    });
  }
}

/** Give each (eligible) member a copy. Idempotent: members who already have one are skipped. Returns new recipients. */
export async function fanOutAssignment(a: ClassAssignment, onlyUserIds?: string[]) {
  const classroom = await db.classroom.findUnique({ where: { id: a.classroomId }, select: { levelId: true } });
  if (!classroom) return [];
  const targets = await recipients(a.classroomId, classroom.levelId, onlyUserIds);
  const created: string[] = [];
  for (const { id: enrollmentId, userId } of targets) {
    if (a.kind === "HOMEWORK") {
      if (await db.homeworkTask.findFirst({ where: { assignmentId: a.id, userId } })) continue;
      await db.homeworkTask.create({
        data: { userId, enrollmentId, assignmentId: a.id, title: a.title, description: a.description, priority: a.priority, dueDate: a.dueDate, materialId: a.materialId },
      });
    } else if (a.kind === "BOOK") {
      if (await db.book.findFirst({ where: { assignmentId: a.id, userId } })) continue;
      await db.book.create({
        data: { userId, enrollmentId, assignmentId: a.id, title: a.title, author: a.author, totalPages: a.totalPages, description: a.description },
      });
    } else {
      if (await db.vocabularyCollection.findFirst({ where: { assignmentId: a.id, userId } })) continue;
      const col = await db.vocabularyCollection.create({ data: { userId, assignmentId: a.id, name: a.title, description: a.description } });
      await addWordsToCollection(userId, classroom.levelId, col.id, parseWords(a.words));
    }
    created.push(userId);
  }
  return created;
}

/** Push the teacher's edits to every copy. Learner-owned fields (status, pages read, reviews) are untouched. */
export async function pushAssignmentUpdate(a: ClassAssignment) {
  if (a.kind === "HOMEWORK") {
    await db.homeworkTask.updateMany({
      where: { assignmentId: a.id },
      data: { title: a.title, description: a.description, priority: a.priority, dueDate: a.dueDate, materialId: a.materialId },
    });
  } else if (a.kind === "BOOK") {
    await db.book.updateMany({ where: { assignmentId: a.id }, data: { title: a.title, author: a.author, totalPages: a.totalPages, description: a.description } });
  } else {
    const classroom = await db.classroom.findUnique({ where: { id: a.classroomId }, select: { levelId: true } });
    const cols = await db.vocabularyCollection.findMany({ where: { assignmentId: a.id } });
    const words = parseWords(a.words);
    const keep = new Set(words.map((w) => w.word.toLowerCase()));
    for (const col of cols) {
      await db.vocabularyCollection.update({ where: { id: col.id }, data: { name: a.title, description: a.description } });
      if (classroom) await addWordsToCollection(col.userId, classroom.levelId, col.id, words);
      // Words taken off the list leave the collection; the learner keeps them in their word list.
      const items = await db.vocabularyCollectionItem.findMany({ where: { collectionId: col.id }, include: { vocabulary: { select: { word: true } } } });
      const drop = items.filter((i) => !keep.has(i.vocabulary.word.toLowerCase())).map((i) => i.vocabularyId);
      if (drop.length) await db.vocabularyCollectionItem.deleteMany({ where: { collectionId: col.id, vocabularyId: { in: drop } } });
    }
  }
}

/**
 * Retract an assignment before deleting it: homework copies are removed, untouched book copies
 * are removed (started ones stay in the learner's library), vocabulary collections are removed
 * but the words stay in each learner's list with their review history.
 */
export async function retractAssignment(a: ClassAssignment) {
  if (a.kind === "HOMEWORK") {
    await db.homeworkTask.deleteMany({ where: { assignmentId: a.id } });
  } else if (a.kind === "BOOK") {
    await db.book.updateMany({
      where: { assignmentId: a.id, status: "WANT_TO_READ", currentPage: 0, slotNumber: null, deletedAt: null },
      data: { deletedAt: new Date() },
    });
  } else {
    await db.vocabularyCollection.deleteMany({ where: { assignmentId: a.id } });
  }
}

/** A learner just joined a class: copy everything already assigned to it. */
export async function syncAssignmentsForMember(classroomId: string, userId: string) {
  const list = await db.classAssignment.findMany({ where: { classroomId }, orderBy: { createdAt: "asc" } });
  for (const a of list) await fanOutAssignment(a, [userId]);
  return list.length;
}
