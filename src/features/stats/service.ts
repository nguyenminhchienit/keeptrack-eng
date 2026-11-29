import "server-only";
import { db } from "@/lib/db";
import { computeStreaks, todayKey } from "@/lib/dates";

/** All dates (YYYY-MM-DD) on which the user studied: sessions or daily check-ins. */
export async function activeDateKeys(userId: string, enrollmentId?: string | null): Promise<Set<string>> {
  const where = enrollmentId ? { userId, enrollmentId } : { userId };
  const [sessions, checkins] = await Promise.all([
    db.studySession.findMany({ where, select: { localDate: true }, distinct: ["localDate"] }),
    db.dailyCheckin.findMany({ where, select: { localDate: true } }),
  ]);
  return new Set([...sessions.map((s) => s.localDate), ...checkins.map((c) => c.localDate)]);
}

export async function getStreaks(userId: string, timezone: string) {
  const keys = await activeDateKeys(userId);
  return { ...computeStreaks(keys, todayKey(timezone)), totalDays: keys.size };
}

/** Minutes studied per local date (optionally limited to a level and date range). */
export async function minutesByDate(userId: string, opts: { enrollmentId?: string | null; from?: string; to?: string } = {}) {
  const rows = await db.studySession.groupBy({
    by: ["localDate"],
    where: {
      userId,
      ...(opts.enrollmentId ? { enrollmentId: opts.enrollmentId } : {}),
      ...(opts.from || opts.to ? { localDate: { ...(opts.from ? { gte: opts.from } : {}), ...(opts.to ? { lte: opts.to } : {}) } } : {}),
    },
    _sum: { durationMinutes: true },
  });
  return new Map(rows.map((r) => [r.localDate, r._sum.durationMinutes ?? 0]));
}

export async function minutesBySkill(userId: string, opts: { enrollmentId?: string | null; from?: string; to?: string } = {}) {
  const rows = await db.studySession.groupBy({
    by: ["skill"],
    where: {
      userId,
      ...(opts.enrollmentId ? { enrollmentId: opts.enrollmentId } : {}),
      ...(opts.from || opts.to ? { localDate: { ...(opts.from ? { gte: opts.from } : {}), ...(opts.to ? { lte: opts.to } : {}) } } : {}),
    },
    _sum: { durationMinutes: true },
    _count: true,
  });
  return rows.map((r) => ({ skill: r.skill, minutes: r._sum.durationMinutes ?? 0, sessions: r._count }));
}
