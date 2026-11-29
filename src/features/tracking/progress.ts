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

/** Progress of one enrollment's Keep-Track Sheet, computed from real records. */
export async function computeLevelProgress(userId: string, enrollmentId: string): Promise<LevelProgress> {
  const enrollment = await db.userLevelEnrollment.findFirst({
    where: { id: enrollmentId, userId },
    include: { templateVersion: { include: { sections: { orderBy: { displayOrder: "asc" } } } } },
  });
  if (!enrollment) return { sections: [], totalCells: 0, completedCells: 0, overallPercent: 0 };

  const sections: SectionProgress[] = [];
  for (const s of enrollment.templateVersion.sections) {
    let completed = 0;
    const type = s.type as SectionType;
    if (type === "ATTENDANCE") {
      const primary = await db.classGroup.findFirst({ where: { enrollmentId, isPrimary: true } });
      completed = primary
        ? await db.attendanceRecord.count({
            where: { classGroupId: primary.id, status: { in: ATTENDED_STATUSES }, sessionNumber: { lte: s.cellCount } },
          })
        : 0;
    } else if (type === "UNITS") {
      completed = await db.courseUnit.count({
        where: { course: { enrollmentId, trackingSectionKey: s.key, deletedAt: null }, status: "COMPLETED", number: { lte: s.cellCount } },
      });
    } else if (type === "BOOKS") {
      completed = await db.book.count({
        where: { enrollmentId, deletedAt: null, status: "COMPLETED", slotNumber: { gte: 1, lte: s.cellCount } },
      });
    } else {
      completed = await db.trackingCompletion.count({
        where: { enrollmentId, status: "COMPLETED", item: { sectionId: s.id } },
      });
    }
    completed = Math.min(completed, s.cellCount);
    sections.push({ id: s.id, key: s.key, type, title: s.title, total: s.cellCount, completed, percent: percent(completed, s.cellCount) });
  }
  const totalCells = sections.reduce((a, s) => a + s.total, 0);
  const completedCells = sections.reduce((a, s) => a + s.completed, 0);
  return { sections, totalCells, completedCells, overallPercent: percent(completedCells, totalCells) };
}
