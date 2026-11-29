import "server-only";
import { db } from "@/lib/db";
import { parseJson } from "@/lib/utils";
import { todayKey, localDateKey } from "@/lib/dates";
import { SPACED_REPETITION_DEFAULT_INTERVALS } from "@/lib/templates/cells";
import type { EnrollmentWithTemplate } from "@/lib/dal/context";
import type { SectionType } from "@/lib/constants";

/**
 * Lazily create the domain records that back sheet sections:
 * - ATTENDANCE → a primary ClassGroup with totalSessions = cell count
 * - UNITS → a Course with one CourseUnit per cell (number 1..N)
 * Safe to call repeatedly; never deletes or rewrites user data.
 */
export async function ensureSheetBacking(userId: string, enrollment: EnrollmentWithTemplate) {
  for (const s of enrollment.templateVersion.sections) {
    if (s.type === "ATTENDANCE") {
      const primary = await db.classGroup.findFirst({ where: { enrollmentId: enrollment.id, isPrimary: true } });
      if (!primary) {
        const profile = await db.profile.findUnique({ where: { userId } });
        await db.classGroup.create({
          data: {
            userId,
            enrollmentId: enrollment.id,
            name: profile?.className || `${enrollment.level.name} class`,
            totalSessions: s.cellCount,
            isPrimary: true,
          },
        });
      }
    }
    if (s.type === "UNITS") {
      let course = await db.course.findFirst({ where: { enrollmentId: enrollment.id, trackingSectionKey: s.key, deletedAt: null } });
      if (!course) {
        course = await db.course.create({
          data: { userId, enrollmentId: enrollment.id, title: s.title, description: `Linked to the "${s.title}" section of your Keep-Track Sheet.`, trackingSectionKey: s.key },
        });
      }
      const existing = await db.courseUnit.findMany({ where: { courseId: course.id }, select: { number: true } });
      const have = new Set(existing.map((u) => u.number));
      const missing = Array.from({ length: s.cellCount }, (_, i) => i + 1).filter((n) => !have.has(n));
      if (missing.length) {
        await db.courseUnit.createMany({ data: missing.map((n) => ({ courseId: course.id, number: n, title: `Unit ${n}` })) });
      }
    }
  }
}

export type CellState = "empty" | "done" | "progress" | "absent" | "late" | "excused" | "overdue" | "due" | "upcoming" | "assigned";

export interface SheetCell {
  itemId: string;
  position: number;
  number: number;
  row: number;
  label: string;
  state: CellState;
  date: string | null; // completion / record date (YYYY-MM-DD)
  dueDate: string | null;
  title: string | null;
  notes: string | null;
  refId: string | null; // backing record id (unit, book, attendance)
  meta: Record<string, string | number | null>;
}

export interface SheetSection {
  id: string;
  key: string;
  type: SectionType;
  title: string;
  description: string | null;
  rows: number;
  columns: number;
  cellCount: number;
  intervals: number[];
  completed: number;
  cells: SheetCell[];
  backingId: string | null; // class group / course id
}

export async function loadSheet(userId: string, enrollment: EnrollmentWithTemplate, timezone: string) {
  await ensureSheetBacking(userId, enrollment);
  const today = todayKey(timezone);
  const key = (d: Date | null | undefined) => (d ? localDateKey(d, timezone) : null);

  const sectionsDb = await db.templateSection.findMany({
    where: { versionId: enrollment.templateVersionId },
    include: { items: { orderBy: { position: "asc" } } },
    orderBy: { displayOrder: "asc" },
  });
  const completions = await db.trackingCompletion.findMany({
    where: { enrollmentId: enrollment.id },
    include: {
      studySession: { select: { id: true, title: true, durationMinutes: true, skill: true } },
      vocabularyItem: { select: { id: true, word: true } },
      collection: { select: { id: true, name: true } },
    },
  });
  const byItem = new Map(completions.map((c) => [c.itemId, c]));

  const sections: SheetSection[] = [];
  for (const s of sectionsDb) {
    const type = s.type as SectionType;
    const config = parseJson<{ intervals?: number[] }>(s.config, {});
    const base = (it: (typeof s.items)[number]): SheetCell => ({
      itemId: it.id,
      position: it.position,
      number: it.number,
      row: it.row,
      label: it.label,
      state: "empty",
      date: null,
      dueDate: null,
      title: null,
      notes: null,
      refId: null,
      meta: {},
    });
    let cells: SheetCell[] = [];
    let backingId: string | null = null;

    if (type === "ATTENDANCE") {
      const group = await db.classGroup.findFirst({ where: { enrollmentId: enrollment.id, isPrimary: true }, include: { records: true } });
      backingId = group?.id ?? null;
      const recs = new Map((group?.records ?? []).map((r) => [r.sessionNumber, r]));
      cells = s.items.map((it) => {
        const c = base(it);
        const r = recs.get(it.position);
        if (r) {
          c.state = r.status === "PRESENT" ? "done" : r.status === "LATE" ? "late" : r.status === "EXCUSED" ? "excused" : "absent";
          c.date = r.date;
          c.notes = r.notes;
          c.refId = r.id;
          c.meta = { status: r.status };
        }
        return c;
      });
    } else if (type === "UNITS") {
      const course = await db.course.findFirst({
        where: { enrollmentId: enrollment.id, trackingSectionKey: s.key, deletedAt: null },
        include: { units: { include: { _count: { select: { tasks: true, lessons: true } }, tasks: { select: { status: true } } } } },
      });
      backingId = course?.id ?? null;
      const units = new Map((course?.units ?? []).map((u) => [u.number, u]));
      cells = s.items.map((it) => {
        const c = base(it);
        const u = units.get(it.position);
        if (u) {
          c.refId = u.id;
          c.title = u.title;
          c.notes = u.notes;
          c.date = key(u.completedAt);
          c.state = u.status === "COMPLETED" ? "done" : u.status === "IN_PROGRESS" ? "progress" : "empty";
          c.meta = {
            status: u.status,
            description: u.description,
            tasks: u._count.tasks,
            tasksDone: u.tasks.filter((t) => t.status === "COMPLETED").length,
            lessons: u._count.lessons,
          };
        }
        return c;
      });
    } else if (type === "BOOKS") {
      const books = await db.book.findMany({ where: { enrollmentId: enrollment.id, deletedAt: null, slotNumber: { not: null } } });
      const bySlot = new Map(books.map((b) => [b.slotNumber!, b]));
      cells = s.items.map((it) => {
        const c = base(it);
        const b = bySlot.get(it.position);
        if (b) {
          c.refId = b.id;
          c.title = b.title;
          c.date = key(b.completedAt);
          c.state = b.status === "COMPLETED" ? "done" : b.status === "READING" ? "progress" : "assigned";
          c.meta = { status: b.status, author: b.author, coverUrl: b.coverUrl, currentPage: b.currentPage, totalPages: b.totalPages };
        }
        return c;
      });
    } else {
      cells = s.items.map((it) => {
        const c = base(it);
        const comp = byItem.get(it.id);
        if (comp) {
          c.refId = comp.id;
          c.title = comp.title;
          c.notes = comp.notes;
          c.date = key(comp.completedAt);
          c.dueDate = key(comp.dueAt);
          if (comp.status === "COMPLETED") c.state = "done";
          else if (c.dueDate) c.state = c.dueDate < today ? "overdue" : c.dueDate === today ? "due" : "upcoming";
          else if (c.title) c.state = "assigned";
          c.meta = {
            sessionId: comp.studySession?.id ?? null,
            sessionTitle: comp.studySession?.title ?? null,
            sessionMinutes: comp.studySession?.durationMinutes ?? null,
            vocabularyId: comp.vocabularyItem?.id ?? null,
            vocabularyWord: comp.vocabularyItem?.word ?? null,
            collectionId: comp.collection?.id ?? null,
            collectionName: comp.collection?.name ?? null,
          };
        }
        return c;
      });
    }

    const completed = cells.filter((c) => c.state === "done" || (type === "ATTENDANCE" && c.state === "late")).length;
    sections.push({
      id: s.id,
      key: s.key,
      type,
      title: s.title,
      description: s.description,
      rows: s.rows,
      columns: s.columns,
      cellCount: s.cellCount,
      intervals: config.intervals ?? SPACED_REPETITION_DEFAULT_INTERVALS,
      completed,
      cells,
      backingId,
    });
  }
  return { sections, today };
}

export type SheetData = Awaited<ReturnType<typeof loadSheet>>;
