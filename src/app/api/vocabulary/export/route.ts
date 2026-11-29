import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth/session";
import { VOCAB_CSV_COLUMNS, toCsv } from "@/features/vocabulary/csv";

// GET /api/vocabulary/export?format=csv|json&levelId=<uuid>&collectionId=<uuid>
// Always scoped to the signed-in user's own words.
export async function GET(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const url = new URL(req.url);
  const format = url.searchParams.get("format") === "json" ? "json" : "csv";
  const levelId = url.searchParams.get("levelId");
  const collectionId = url.searchParams.get("collectionId");

  const items = await db.vocabularyItem.findMany({
    where: {
      userId: user.id,
      deletedAt: null,
      ...(levelId ? { levelId } : {}),
      ...(collectionId ? { collections: { some: { collectionId, collection: { userId: user.id } } } } : {}),
    },
    include: { level: { select: { code: true } } },
    orderBy: { word: "asc" },
  });
  const stamp = new Date().toISOString().slice(0, 10);

  if (format === "json") {
    const body = items.map((v) => ({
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
      level: v.level?.code ?? null,
      review: { easeFactor: v.easeFactor, intervalDays: v.intervalDays, repetitions: v.repetitions, nextReviewAt: v.nextReviewAt },
    }));
    return new NextResponse(JSON.stringify(body, null, 2), {
      headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": `attachment; filename="vocabulary-${stamp}.json"` },
    });
  }

  const header = [...VOCAB_CSV_COLUMNS, "notes", "level", "nextReviewAt"];
  const rows = items.map((v) => [
    v.word,
    v.pronunciation,
    v.partOfSpeech,
    v.definition,
    v.vietnameseMeaning,
    v.example,
    v.synonyms,
    v.antonyms,
    v.tags,
    v.difficulty,
    v.notes,
    v.level?.code ?? "",
    v.nextReviewAt?.toISOString() ?? "",
  ]);
  // BOM so Excel opens UTF-8 (Vietnamese) correctly.
  return new NextResponse("﻿" + toCsv(header, rows), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="vocabulary-${stamp}.csv"` },
  });
}
