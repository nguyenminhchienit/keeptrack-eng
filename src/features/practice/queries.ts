import "server-only";
import { db } from "@/lib/db";
import { toCefr } from "@/features/vocabulary/ai";
import type { GrammarStructure } from "./structures";

/** The learner's AI-generated structures, oldest first so new ones join the end of each level's list. */
export async function listSavedStructures(userId: string): Promise<GrammarStructure[]> {
  const rows = await db.practiceStructure.findMany({ where: { userId }, orderBy: { createdAt: "asc" } });
  return rows.map((r) => ({ id: r.id, level: toCefr(r.level), name: r.name, formula: r.formula, example: r.example, vi: r.vi, custom: true }));
}
