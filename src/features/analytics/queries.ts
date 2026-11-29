import "server-only";
import { db } from "@/lib/db";
import { DATE_KEY_RE, dateKeyRange, dateKeyToInstant, localDateKey, shiftDateKey, todayKey } from "@/lib/dates";
import { getStreaks } from "@/features/stats/service";
import { computeLevelProgress, ATTENDED_STATUSES } from "@/features/tracking/progress";
import { percent } from "@/lib/utils";

export type RangePreset = "7d" | "30d" | "90d" | "year" | "custom";

export interface AnalyticsFilter {
  preset: RangePreset;
  from: string;
  to: string;
  scope: "level" | "all";
}

/** Parse URL params into a validated filter (custom ranges capped at ~3 years). */
export function parseFilter(params: { range?: string; from?: string; to?: string; scope?: string }, timezone: string): AnalyticsFilter {
  const today = todayKey(timezone);
  const scope = params.scope === "all" ? "all" : "level";
  const preset = (["7d", "30d", "90d", "year", "custom"].includes(params.range ?? "") ? params.range : "30d") as RangePreset;
  if (preset === "custom" && params.from && params.to && DATE_KEY_RE.test(params.from) && DATE_KEY_RE.test(params.to)) {
    let [from, to] = params.from <= params.to ? [params.from, params.to] : [params.to, params.from];
    if (to > today) to = today;
    if (from < shiftDateKey(to, -1100)) from = shiftDateKey(to, -1100);
    return { preset, from, to, scope };
  }
  const p = preset === "custom" ? "30d" : preset;
  const from = p === "year" ? `${today.slice(0, 4)}-01-01` : shiftDateKey(today, -(Number(p.replace("d", "")) - 1));
  return { preset: p, from, to: today, scope };
}

export async function getAnalytics(userId: string, timezone: string, filter: AnalyticsFilter, currentEnrollmentId: string | null) {
  const enrollmentId = filter.scope === "level" ? currentEnrollmentId : null;
  const e = enrollmentId ? { enrollmentId } : {};
  const enrollment = enrollmentId ? await db.userLevelEnrollment.findFirst({ where: { id: enrollmentId, userId } }) : null;
  const levelFilter = enrollment ? { levelId: enrollment.levelId } : {};
  const fromInstant = dateKeyToInstant(filter.from, timezone, "00:00");
  const toInstant = new Date(dateKeyToInstant(shiftDateKey(filter.to, 1), timezone, "00:00").getTime() - 1);
  const days = dateKeyRange(filter.from, filter.to);

  const [sessions, vocabBefore, vocabInRange, reviews, tasks, units, books, attendance, streaks, allTime] = await Promise.all([
    db.studySession.findMany({
      where: { userId, ...e, localDate: { gte: filter.from, lte: filter.to } },
      orderBy: { startedAt: "desc" },
      include: { enrollment: { include: { level: true } } },
    }),
    db.vocabularyItem.count({ where: { userId, deletedAt: null, ...levelFilter, createdAt: { lt: fromInstant } } }),
    db.vocabularyItem.findMany({ where: { userId, deletedAt: null, ...levelFilter, createdAt: { gte: fromInstant, lte: toInstant } }, select: { createdAt: true } }),
    db.vocabularyReview.findMany({
      where: { userId, localDate: { gte: filter.from, lte: filter.to }, ...(enrollment ? { vocabulary: { levelId: enrollment.levelId } } : {}) },
      orderBy: { reviewedAt: "desc" },
      include: { vocabulary: { select: { word: true } } },
    }),
    db.homeworkTask.groupBy({ by: ["status"], where: { userId, ...e }, _count: true }),
    db.courseUnit.groupBy({ by: ["status"], where: { course: { userId, deletedAt: null, ...e } }, _count: true }),
    db.book.findMany({ where: { userId, deletedAt: null, ...e }, select: { title: true, status: true, currentPage: true, totalPages: true, completedAt: true } }),
    db.attendanceRecord.groupBy({ by: ["status"], where: { userId, ...e, date: { gte: filter.from, lte: filter.to } }, _count: true }),
    getStreaks(userId, timezone),
    db.studySession.groupBy({ by: ["localDate"], where: { userId, ...e }, _sum: { durationMinutes: true } }),
  ]);

  // Time series
  const byDay = new Map<string, number>();
  for (const s of sessions) byDay.set(s.localDate, (byDay.get(s.localDate) ?? 0) + s.durationMinutes);
  const daily = days.map((d) => ({ date: d, minutes: byDay.get(d) ?? 0 }));

  const bySkill = new Map<string, { minutes: number; sessions: number }>();
  for (const s of sessions) {
    const cur = bySkill.get(s.skill) ?? { minutes: 0, sessions: 0 };
    cur.minutes += s.durationMinutes;
    cur.sessions += 1;
    bySkill.set(s.skill, cur);
  }
  const skills = [...bySkill.entries()].map(([skill, v]) => ({ skill, ...v })).sort((a, b) => b.minutes - a.minutes);

  const vocabByDay = new Map<string, number>();
  for (const v of vocabInRange) {
    const k = localDateKey(v.createdAt, timezone);
    vocabByDay.set(k, (vocabByDay.get(k) ?? 0) + 1);
  }
  let running = vocabBefore;
  const vocabGrowth = days.map((d) => {
    running += vocabByDay.get(d) ?? 0;
    return { date: d, total: running, added: vocabByDay.get(d) ?? 0 };
  });

  const byYear = new Map<string, number>();
  for (const r of allTime) byYear.set(r.localDate.slice(0, 4), (byYear.get(r.localDate.slice(0, 4)) ?? 0) + (r._sum.durationMinutes ?? 0));
  const yearly = [...byYear.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([year, minutes]) => ({ year, minutes }));

  const count = (rows: { status: string; _count: number }[], st?: string[]) => rows.filter((r) => !st || st.includes(r.status)).reduce((a, r) => a + r._count, 0);
  const totalMinutes = sessions.reduce((a, s) => a + s.durationMinutes, 0);
  const activeDays = daily.filter((d) => d.minutes > 0).length;
  const attendanceTotal = count(attendance, ["PRESENT", "LATE", "ABSENT"]);
  const attended = count(attendance, ATTENDED_STATUSES);
  const booksWithPages = books.filter((b) => b.totalPages);

  // Level comparison (always across every enrollment)
  const enrollments = await db.userLevelEnrollment.findMany({
    where: { userId, status: { not: "REVOKED" } },
    include: { level: true },
    orderBy: { level: { displayOrder: "asc" } },
  });
  const levels = [];
  for (const en of enrollments) {
    const [progress, mins] = await Promise.all([
      computeLevelProgress(userId, en.id),
      db.studySession.aggregate({ where: { userId, enrollmentId: en.id }, _sum: { durationMinutes: true } }),
    ]);
    levels.push({
      enrollmentId: en.id,
      code: en.level.code,
      name: en.level.name,
      status: en.status,
      overallPercent: progress.overallPercent,
      totalMinutes: mins._sum.durationMinutes ?? 0,
      sections: progress.sections.map((s) => ({ key: s.key, title: s.title, percent: s.percent, completed: s.completed, total: s.total })),
    });
  }
  const current = levels.find((l) => l.enrollmentId === currentEnrollmentId) ?? null;

  return {
    filter,
    levelName: enrollment ? current?.name ?? null : null,
    summary: {
      totalMinutes,
      sessions: sessions.length,
      avgSessionMinutes: sessions.length ? Math.round(totalMinutes / sessions.length) : 0,
      avgDailyMinutes: days.length ? Math.round(totalMinutes / days.length) : 0,
      activeDays,
      rangeDays: days.length,
      currentStreak: streaks.current,
      longestStreak: streaks.longest,
      vocabAdded: vocabInRange.length,
      vocabTotal: vocabBefore + vocabInRange.length,
      reviews: reviews.length,
      tasksCompleted: count(tasks, ["COMPLETED"]),
      tasksTotal: count(tasks),
      unitsCompleted: count(units, ["COMPLETED"]),
      unitsTotal: count(units),
      booksCompleted: books.filter((b) => b.status === "COMPLETED").length,
      booksCompletedInRange: books.filter((b) => b.completedAt && b.completedAt >= fromInstant && b.completedAt <= toInstant).length,
      booksReading: books.filter((b) => b.status === "READING").length,
      booksTotal: books.length,
      pagesRead: booksWithPages.reduce((a, b) => a + b.currentPage, 0),
      pagesTotal: booksWithPages.reduce((a, b) => a + (b.totalPages ?? 0), 0),
      attendancePercent: percent(attended, attendanceTotal),
      attendanceRecords: attendanceTotal,
      levelPercent: current?.overallPercent ?? null,
    },
    daily,
    skills,
    vocabGrowth,
    yearly,
    levels,
    books: books
      .filter((b) => b.status === "READING" || b.status === "COMPLETED")
      .map((b) => ({ title: b.title, status: b.status, percent: b.totalPages ? percent(b.currentPage, b.totalPages) : b.status === "COMPLETED" ? 100 : 0 })),
    sessionRows: sessions.slice(0, 500).map((s) => ({
      date: s.localDate,
      title: s.title,
      skill: s.skill,
      minutes: s.durationMinutes,
      level: s.enrollment.level.name,
      source: s.source,
    })),
    reviewRows: reviews.slice(0, 500).map((r) => ({ date: r.localDate, word: r.vocabulary.word, rating: r.rating, intervalAfter: r.intervalAfter })),
  };
}

export type AnalyticsData = Awaited<ReturnType<typeof getAnalytics>>;
