import "server-only";
import { startOfWeek, format, parseISO, subMonths, startOfMonth, endOfMonth, subWeeks } from "date-fns";
import { db } from "@/lib/db";
import { localDateKey, shiftDateKey, todayKey } from "@/lib/dates";
import { computeLevelProgress } from "@/features/tracking/progress";
import { activeDateKeys, getStreaks, minutesByDate, minutesBySkill } from "@/features/stats/service";
import type { EnrollmentWithTemplate } from "@/lib/dal/context";

export interface ActivityItem {
  id: string;
  kind: "session" | "review" | "hour" | "unit" | "book" | "attendance";
  title: string;
  detail: string;
  at: string; // ISO
}

/** Everything the dashboard shows, computed from real records for the selected level. */
export async function loadDashboard(userId: string, enrollment: EnrollmentWithTemplate, timezone: string, dailyTargetMinutes: number) {
  const today = todayKey(timezone);
  const yearAgo = shiftDateKey(today, -364);
  const startOfToday = new Date(Date.now() - 36 * 3_600_000); // generous window; filtered by local date below
  const levelId = enrollment.levelId;
  const eid = enrollment.id;

  const [
    progress,
    streaks,
    levelDays,
    levelMinutes,
    dailyMap,
    skills,
    todaySessions,
    unitsCompleted,
    tasksCompleted,
    booksCompleted,
    vocabTotal,
    vocabMastered,
    vocabDue,
    reviewsToday,
    srDue,
    homeworkDue,
    upcomingSr,
    checkin,
    motivations,
  ] = await Promise.all([
    computeLevelProgress(userId, eid),
    getStreaks(userId, timezone),
    activeDateKeys(userId, eid),
    db.studySession.aggregate({ where: { userId, enrollmentId: eid }, _sum: { durationMinutes: true }, _count: true }),
    minutesByDate(userId, { enrollmentId: eid, from: yearAgo, to: today }),
    minutesBySkill(userId, { enrollmentId: eid }),
    db.studySession.findMany({ where: { userId, enrollmentId: eid, localDate: today }, orderBy: { startedAt: "asc" } }),
    db.courseUnit.count({ where: { status: "COMPLETED", course: { userId, enrollmentId: eid, deletedAt: null } } }),
    db.homeworkTask.count({ where: { userId, enrollmentId: eid, status: "COMPLETED" } }),
    db.book.count({ where: { userId, enrollmentId: eid, deletedAt: null, status: "COMPLETED" } }),
    db.vocabularyItem.count({ where: { userId, levelId, deletedAt: null } }),
    db.vocabularyItem.count({ where: { userId, levelId, deletedAt: null, intervalDays: { gte: 21 } } }),
    db.vocabularyItem.count({ where: { userId, deletedAt: null, nextReviewAt: { lte: new Date() } } }),
    db.vocabularyReview.count({ where: { userId, localDate: today } }),
    db.trackingCompletion.count({
      where: { userId, enrollmentId: eid, status: { not: "COMPLETED" }, dueAt: { lte: new Date(Date.now() + 86_400_000) }, item: { section: { type: "SPACED_REPETITION" } } },
    }),
    db.homeworkTask.findMany({
      where: { userId, enrollmentId: eid, status: { not: "COMPLETED" }, dueDate: { not: null, lte: shiftDateKey(today, 7) } },
      orderBy: [{ dueDate: "asc" }, { priority: "desc" }],
      take: 6,
    }),
    db.trackingCompletion.findMany({
      where: { userId, enrollmentId: eid, status: { not: "COMPLETED" }, dueAt: { not: null }, item: { section: { type: "SPACED_REPETITION" } } },
      include: { item: true },
      orderBy: { dueAt: "asc" },
      take: 4,
    }),
    db.dailyCheckin.findUnique({ where: { userId_localDate: { userId, localDate: today } } }),
    db.userMotivation.findMany({ where: { userId }, orderBy: { displayOrder: "asc" }, take: 3 }),
  ]);

  const todayMinutes = todaySessions.reduce((a, s) => a + s.durationMinutes, 0);

  // Today's completed activities
  const [hoursToday, unitsToday, tasksToday] = await Promise.all([
    db.trackingCompletion.findMany({
      where: { userId, enrollmentId: eid, status: "COMPLETED", completedAt: { gte: startOfToday }, item: { section: { type: "HOURS" } } },
      select: { completedAt: true },
    }),
    db.courseUnit.findMany({ where: { status: "COMPLETED", completedAt: { gte: startOfToday }, course: { userId, enrollmentId: eid } }, select: { completedAt: true, title: true } }),
    db.homeworkTask.findMany({ where: { userId, enrollmentId: eid, status: "COMPLETED", completedAt: { gte: startOfToday } }, select: { completedAt: true, title: true } }),
  ]);
  const isToday = (d: Date | null) => !!d && localDateKey(d, timezone) === today;
  const completedToday = [
    ...(hoursToday.filter((h) => isToday(h.completedAt)).length
      ? [{ label: "Self-study hours", detail: `${hoursToday.filter((h) => isToday(h.completedAt)).length} cell(s) completed` }]
      : []),
    ...(reviewsToday ? [{ label: "Vocabulary review", detail: `${reviewsToday} word(s) reviewed` }] : []),
    ...unitsToday.filter((u) => isToday(u.completedAt)).map((u) => ({ label: u.title, detail: "Unit completed" })),
    ...tasksToday.filter((t) => isToday(t.completedAt)).map((t) => ({ label: t.title, detail: "Homework done" })),
  ];
  const pending = [
    ...(vocabDue ? [{ label: `${vocabDue} word(s) due for review`, href: "/spaced-repetition?tab=review" }] : []),
    ...(srDue ? [{ label: `${srDue} spaced repetition cell(s) due`, href: "/sheet#spaced-repetition" }] : []),
    ...homeworkDue.filter((t) => t.dueDate! <= today).map((t) => ({ label: `${t.title} (${t.dueDate! < today ? "overdue" : "due today"})`, href: "/homework" })),
    ...(todayMinutes < dailyTargetMinutes
      ? [{ label: `Tick ${Math.ceil((dailyTargetMinutes - todayMinutes) / 60)} more self-study hour(s) today`, href: "/sheet#hours" }]
      : []),
  ];

  // Heatmap: last 53 weeks aligned to Monday
  const heatStart = format(startOfWeek(parseISO(yearAgo), { weekStartsOn: 1 }), "yyyy-MM-dd");
  const heat: { date: string; minutes: number }[] = [];
  for (let d = heatStart; d <= today; d = shiftDateKey(d, 1)) heat.push({ date: d, minutes: dailyMap.get(d) ?? 0 });

  // Weekly hours: last 12 weeks
  const weeks: { label: string; hours: number }[] = [];
  const thisWeek = startOfWeek(parseISO(today), { weekStartsOn: 1 });
  for (let i = 11; i >= 0; i--) {
    const ws = subWeeks(thisWeek, i);
    const wsKey = format(ws, "yyyy-MM-dd");
    let mins = 0;
    for (let k = 0; k < 7; k++) mins += dailyMap.get(shiftDateKey(wsKey, k)) ?? 0;
    weeks.push({ label: format(ws, "MMM d"), hours: Math.round((mins / 60) * 10) / 10 });
  }

  // Monthly progress: cumulative completed sheet cells at the end of each of the last 6 months
  const monthly = await cumulativeSheetProgress(userId, enrollment, timezone, today, progress.totalCells);

  const recent = await recentActivity(userId, eid);

  return {
    today,
    progress,
    stats: {
      totalMinutes: levelMinutes._sum.durationMinutes ?? 0,
      sessions: levelMinutes._count,
      studyDays: levelDays.size,
      currentStreak: streaks.current,
      longestStreak: streaks.longest,
      unitsCompleted,
      tasksCompleted,
      booksCompleted,
      vocabTotal,
      vocabMastered,
    },
    todayInfo: {
      target: dailyTargetMinutes,
      minutes: todayMinutes,
      completed: completedToday,
      pending,
      checkin: checkin ? { mood: checkin.mood, note: checkin.note } : null,
    },
    heat,
    weeks,
    monthly,
    skills: skills.sort((a, b) => b.minutes - a.minutes),
    upcoming: [
      ...homeworkDue.filter((t) => t.dueDate! >= today).map((t) => ({ id: t.id, title: t.title, date: t.dueDate!, kind: "Homework" as const, href: "/homework" })),
      ...upcomingSr.map((c) => ({ id: c.id, title: c.title ?? `Review ${c.item.label}`, date: localDateKey(c.dueAt!, timezone), kind: `SR ${c.item.label}` as const, href: "/sheet#spaced-repetition" })),
    ]
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(0, 6),
    recent,
    motivations: motivations.map((m) => m.text),
  };
}

async function cumulativeSheetProgress(userId: string, enrollment: EnrollmentWithTemplate, timezone: string, today: string, total: number) {
  const eid = enrollment.id;
  const [generic, units, books, primary] = await Promise.all([
    db.trackingCompletion.findMany({ where: { userId, enrollmentId: eid, status: "COMPLETED", completedAt: { not: null } }, select: { completedAt: true } }),
    db.courseUnit.findMany({ where: { status: "COMPLETED", completedAt: { not: null }, course: { userId, enrollmentId: eid, trackingSectionKey: { not: null } } }, select: { completedAt: true } }),
    db.book.findMany({ where: { userId, enrollmentId: eid, deletedAt: null, status: "COMPLETED", slotNumber: { not: null }, completedAt: { not: null } }, select: { completedAt: true } }),
    db.classGroup.findFirst({ where: { enrollmentId: eid, isPrimary: true }, include: { records: { where: { status: { in: ["PRESENT", "LATE"] } }, select: { date: true } } } }),
  ]);
  const keys = [
    ...generic.map((g) => localDateKey(g.completedAt!, timezone)),
    ...units.map((u) => localDateKey(u.completedAt!, timezone)),
    ...books.map((b) => localDateKey(b.completedAt!, timezone)),
    ...(primary?.records.map((r) => r.date) ?? []),
  ];
  const now = parseISO(today);
  const out: { label: string; percent: number; cells: number }[] = [];
  for (let i = 5; i >= 0; i--) {
    const m = subMonths(now, i);
    const end = i === 0 ? today : format(endOfMonth(m), "yyyy-MM-dd");
    const cells = keys.filter((k) => k <= end).length;
    out.push({ label: format(startOfMonth(m), "MMM"), cells, percent: total ? Math.round((cells / total) * 1000) / 10 : 0 });
  }
  return out;
}

async function recentActivity(userId: string, enrollmentId: string): Promise<ActivityItem[]> {
  const [reviews, hours, units, books, attendance] = await Promise.all([
    db.vocabularyReview.findMany({ where: { userId }, orderBy: { reviewedAt: "desc" }, take: 4, include: { vocabulary: { select: { word: true } } } }),
    db.trackingCompletion.findMany({ where: { userId, enrollmentId, status: "COMPLETED" }, orderBy: { updatedAt: "desc" }, take: 4, include: { item: { include: { section: true } } } }),
    db.courseUnit.findMany({ where: { status: "COMPLETED", course: { userId, enrollmentId } }, orderBy: { updatedAt: "desc" }, take: 3 }),
    db.book.findMany({ where: { userId, enrollmentId, deletedAt: null }, orderBy: { updatedAt: "desc" }, take: 3 }),
    db.attendanceRecord.findMany({ where: { userId, enrollmentId }, orderBy: { updatedAt: "desc" }, take: 3 }),
  ]);
  const items: ActivityItem[] = [
    ...reviews.map((r) => ({ id: `r-${r.id}`, kind: "review" as const, title: r.vocabulary.word, detail: `Reviewed · ${r.rating.toLowerCase()}`, at: r.reviewedAt.toISOString() })),
    ...hours.map((h) => ({ id: `h-${h.id}`, kind: "hour" as const, title: `${h.item.section.title} ${h.item.label}`, detail: "Cell completed", at: h.updatedAt.toISOString() })),
    ...units.map((u) => ({ id: `u-${u.id}`, kind: "unit" as const, title: u.title, detail: "Unit completed", at: u.updatedAt.toISOString() })),
    ...books.map((b) => ({ id: `b-${b.id}`, kind: "book" as const, title: b.title, detail: b.status === "COMPLETED" ? "Book completed" : `Reading · page ${b.currentPage}${b.totalPages ? `/${b.totalPages}` : ""}`, at: b.updatedAt.toISOString() })),
    ...attendance.map((a) => ({ id: `a-${a.id}`, kind: "attendance" as const, title: `Class session ${a.sessionNumber}`, detail: a.status.toLowerCase(), at: a.updatedAt.toISOString() })),
  ];
  return items.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 8);
}

export type DashboardData = Awaited<ReturnType<typeof loadDashboard>>;
