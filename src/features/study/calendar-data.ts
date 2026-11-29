import "server-only";
import { db } from "@/lib/db";
import { dateKeyToInstant, localDateKey, shiftDateKey } from "@/lib/dates";
import type { Skill } from "@/lib/constants";

export interface DaySummary {
  minutes: number;
  sessions: number;
  hours: number; // completed self-study hour cells
  attendance: string[]; // statuses
  tasksDue: number;
  reviews: number; // vocabulary reviews
  srDue: number; // spaced-repetition cells due (not completed)
  srDone: number;
}

const emptyDay = (): DaySummary => ({ minutes: 0, sessions: 0, hours: 0, attendance: [], tasksDue: 0, reviews: 0, srDue: 0, srDone: 0 });

function rangeInstants(from: string, to: string, tz: string) {
  return { gte: dateKeyToInstant(from, tz, "00:00"), lt: dateKeyToInstant(shiftDateKey(to, 1), tz, "00:00") };
}

/** Per-day summaries for the calendar grid. Level-specific data is scoped to the enrollment. */
export async function loadCalendarRange(userId: string, enrollmentId: string, tz: string, from: string, to: string, skill?: Skill | null) {
  const days: Record<string, DaySummary> = {};
  const day = (k: string) => (days[k] ??= emptyDay());
  const instants = rangeInstants(from, to, tz);

  const [sessions, cells, attendance, tasks, reviews] = await Promise.all([
    db.studySession.findMany({
      where: { userId, enrollmentId, localDate: { gte: from, lte: to }, ...(skill ? { skill } : {}) },
      select: { localDate: true, durationMinutes: true },
    }),
    db.trackingCompletion.findMany({
      where: {
        userId,
        enrollmentId,
        OR: [{ completedAt: instants }, { dueAt: instants }],
        item: { section: { type: { in: ["HOURS", "SPACED_REPETITION"] } } },
      },
      select: { status: true, completedAt: true, dueAt: true, item: { select: { section: { select: { type: true } } } } },
    }),
    db.attendanceRecord.findMany({ where: { userId, enrollmentId, date: { gte: from, lte: to } }, select: { date: true, status: true } }),
    db.homeworkTask.findMany({ where: { userId, enrollmentId, dueDate: { gte: from, lte: to } }, select: { dueDate: true } }),
    db.vocabularyReview.groupBy({ by: ["localDate"], where: { userId, localDate: { gte: from, lte: to } }, _count: true }),
  ]);

  for (const s of sessions) {
    const d = day(s.localDate);
    d.minutes += s.durationMinutes;
    d.sessions++;
  }
  for (const c of cells) {
    const type = c.item.section.type;
    if (c.status === "COMPLETED" && c.completedAt) {
      const k = localDateKey(c.completedAt, tz);
      if (k >= from && k <= to) {
        if (type === "HOURS") day(k).hours++;
        else day(k).srDone++;
      }
    } else if (type === "SPACED_REPETITION" && c.dueAt) {
      const k = localDateKey(c.dueAt, tz);
      if (k >= from && k <= to) day(k).srDue++;
    }
  }
  for (const a of attendance) day(a.date).attendance.push(a.status);
  for (const t of tasks) if (t.dueDate) day(t.dueDate).tasksDue++;
  for (const r of reviews) day(r.localDate).reviews += r._count;
  return days;
}

/** Minutes per day for a whole year (heatmap). */
export async function loadYearMinutes(userId: string, enrollmentId: string, year: number, skill?: Skill | null) {
  const rows = await db.studySession.groupBy({
    by: ["localDate"],
    where: { userId, enrollmentId, localDate: { gte: `${year}-01-01`, lte: `${year}-12-31` }, ...(skill ? { skill } : {}) },
    _sum: { durationMinutes: true },
  });
  return Object.fromEntries(rows.map((r) => [r.localDate, r._sum.durationMinutes ?? 0])) as Record<string, number>;
}

/** Everything that happened (or is due) on one local date. */
export async function loadDayActivity(userId: string, enrollmentId: string, tz: string, date: string) {
  const instants = rangeInstants(date, date, tz);
  const [sessions, cells, attendance, tasks, reviews] = await Promise.all([
    db.studySession.findMany({
      where: { userId, enrollmentId, localDate: date },
      orderBy: { startedAt: "asc" },
      select: { id: true, title: true, skill: true, startedAt: true, endedAt: true, durationMinutes: true, notes: true, source: true, enrollmentId: true },
    }),
    db.trackingCompletion.findMany({
      where: { userId, enrollmentId, OR: [{ completedAt: instants }, { dueAt: instants }], item: { section: { type: { in: ["HOURS", "SPACED_REPETITION"] } } } },
      select: { status: true, completedAt: true, dueAt: true, title: true, item: { select: { label: true, section: { select: { type: true, title: true } } } } },
    }),
    db.attendanceRecord.findMany({
      where: { userId, enrollmentId, date },
      select: { id: true, sessionNumber: true, status: true, notes: true, classGroup: { select: { name: true } } },
    }),
    db.homeworkTask.findMany({ where: { userId, enrollmentId, dueDate: date }, select: { id: true, title: true, status: true, priority: true } }),
    db.vocabularyReview.findMany({
      where: { userId, localDate: date },
      orderBy: { reviewedAt: "asc" },
      select: { id: true, rating: true, vocabulary: { select: { word: true } } },
    }),
  ]);
  const inDay = (d: Date | null) => !!d && localDateKey(d, tz) === date;
  return {
    date,
    sessions: sessions.map((s) => ({ ...s, startedAt: s.startedAt.toISOString(), endedAt: s.endedAt.toISOString() })),
    hours: cells.filter((c) => c.item.section.type === "HOURS" && c.status === "COMPLETED" && inDay(c.completedAt)).map((c) => c.item.label),
    srDone: cells
      .filter((c) => c.item.section.type === "SPACED_REPETITION" && c.status === "COMPLETED" && inDay(c.completedAt))
      .map((c) => ({ label: c.item.label, title: c.title })),
    srDue: cells
      .filter((c) => c.item.section.type === "SPACED_REPETITION" && c.status !== "COMPLETED" && inDay(c.dueAt))
      .map((c) => ({ label: c.item.label, title: c.title })),
    attendance: attendance.map((a) => ({ id: a.id, sessionNumber: a.sessionNumber, status: a.status, notes: a.notes, className: a.classGroup.name })),
    tasks,
    reviews: reviews.map((r) => ({ id: r.id, rating: r.rating, word: r.vocabulary.word })),
  };
}

export type DayActivity = Awaited<ReturnType<typeof loadDayActivity>>;
