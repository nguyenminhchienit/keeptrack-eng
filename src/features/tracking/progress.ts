import "server-only";
import { db } from "@/lib/db";
import { percent } from "@/lib/utils";
import type { SectionType } from "@/lib/constants";

export interface SectionProgress {
  id: string;
  key: string;
  type: SectionType;
  title: string;
  total: number;
  completed: number;
  percent: number;
}

export interface LevelProgress {
  sections: SectionProgress[];
  totalCells: number;
  completedCells: number;
  overallPercent: number;
}

/** Attended = Present or Late. */
export const ATTENDED_STATUSES = ["PRESENT", "LATE"];

export const EMPTY_PROGRESS: LevelProgress = { sections: [], totalCells: 0, completedCells: 0, overallPercent: 0 };

/** Progress of one enrollment's Keep-Track Sheet, computed from real records. */
export async function computeLevelProgress(userId: string, enrollmentId: string): Promise<LevelProgress> {
  return (await computeLevelProgressMany([{ userId, enrollmentId }])).get(enrollmentId) ?? EMPTY_PROGRESS;
}

/**
 * Progress of many enrollments at once (class and admin overviews), keyed by enrollment id.
 * Runs a fixed number of queries however many enrollments are asked for — one per record
 * type, plus one per distinct cell-tick section — instead of ~10 per enrollment. That matters
 * on Turso, where every query is a network round trip and the driver runs them one at a time.
 * An enrollment that does not belong to its userId is left out (callers get EMPTY_PROGRESS).
 */
export async function computeLevelProgressMany(pairs: { userId: string; enrollmentId: string }[]): Promise<Map<string, LevelProgress>> {
  const result = new Map<string, LevelProgress>();
  if (!pairs.length) return result;
  const owner = new Map(pairs.map((p) => [p.enrollmentId, p.userId]));
  const enrollments = (
    await db.userLevelEnrollment.findMany({
      where: { id: { in: [...owner.keys()] } },
      include: { templateVersion: { include: { sections: { orderBy: { displayOrder: "asc" } } } } },
    })
  ).filter((e) => owner.get(e.id) === e.userId);
  if (!enrollments.length) return result;

  const ids = enrollments.map((e) => e.id);
  const allSections = enrollments.flatMap((e) => e.templateVersion.sections);
  const has = (t: SectionType) => allSections.some((s) => s.type === t);
  // Cell-tick sections (hours, spaced repetition, checklists) are counted per section id.
  const tickSectionIds = [
    ...new Set(allSections.filter((s) => !["ATTENDANCE", "UNITS", "BOOKS"].includes(s.type)).map((s) => s.id)),
  ];

  const [primaryGroups, units, books, tickCounts] = await Promise.all([
    has("ATTENDANCE") ? db.classGroup.findMany({ where: { enrollmentId: { in: ids }, isPrimary: true }, select: { id: true, enrollmentId: true } }) : [],
    has("UNITS")
      ? db.courseUnit.findMany({
          where: { status: "COMPLETED", course: { enrollmentId: { in: ids }, deletedAt: null, trackingSectionKey: { not: null } } },
          select: { number: true, course: { select: { enrollmentId: true, trackingSectionKey: true } } },
        })
      : [],
    has("BOOKS")
      ? db.book.findMany({ where: { enrollmentId: { in: ids }, deletedAt: null, status: "COMPLETED", slotNumber: { gte: 1 } }, select: { enrollmentId: true, slotNumber: true } })
      : [],
    Promise.all(
      tickSectionIds.map(async (sectionId) => {
        const rows = await db.trackingCompletion.groupBy({
          by: ["enrollmentId"],
          where: { enrollmentId: { in: ids }, status: "COMPLETED", item: { sectionId } },
          _count: { _all: true },
        });
        return rows.map((r) => [`${r.enrollmentId}:${sectionId}`, r._count._all] as const);
      }),
    ).then((lists) => new Map(lists.flat())),
  ]);

  // First primary class group per enrollment (same choice as a findFirst would make).
  const primaryOf = new Map<string, string>();
  for (const g of primaryGroups) if (!primaryOf.has(g.enrollmentId)) primaryOf.set(g.enrollmentId, g.id);
  const attendance = primaryOf.size
    ? await db.attendanceRecord.findMany({
        where: { classGroupId: { in: [...primaryOf.values()] }, status: { in: ATTENDED_STATUSES } },
        select: { classGroupId: true, sessionNumber: true },
      })
    : [];

  for (const e of enrollments) {
    const sections: SectionProgress[] = e.templateVersion.sections.map((s) => {
      const type = s.type as SectionType;
      let completed: number;
      if (type === "ATTENDANCE") {
        const group = primaryOf.get(e.id);
        completed = group ? attendance.filter((a) => a.classGroupId === group && a.sessionNumber <= s.cellCount).length : 0;
      } else if (type === "UNITS") {
        completed = units.filter((u) => u.course.enrollmentId === e.id && u.course.trackingSectionKey === s.key && u.number <= s.cellCount).length;
      } else if (type === "BOOKS") {
        completed = books.filter((b) => b.enrollmentId === e.id && (b.slotNumber ?? 0) <= s.cellCount).length;
      } else {
        completed = tickCounts.get(`${e.id}:${s.id}`) ?? 0;
      }
      completed = Math.min(completed, s.cellCount);
      return { id: s.id, key: s.key, type, title: s.title, total: s.cellCount, completed, percent: percent(completed, s.cellCount) };
    });
    const totalCells = sections.reduce((a, s) => a + s.total, 0);
    const completedCells = sections.reduce((a, s) => a + s.completed, 0);
    result.set(e.id, { sections, totalCells, completedCells, overallPercent: percent(completedCells, totalCells) });
  }
  return result;
}
