import "server-only";
import { db } from "@/lib/db";
import { localTimeHM, todayKey, weekdayOfKey, shiftDateKey } from "@/lib/dates";
import { parseJson } from "@/lib/utils";
import type { UserSettings } from "@prisma/client";

export type NotificationType = "DAILY_REMINDER" | "VOCAB_REVIEW" | "HOMEWORK" | "STREAK" | "LEVEL" | "SYSTEM";

const PREF_BY_TYPE: Partial<Record<NotificationType, keyof UserSettings>> = {
  DAILY_REMINDER: "notifyDaily",
  VOCAB_REVIEW: "notifyVocab",
  HOMEWORK: "notifyHomework",
  STREAK: "notifyStreak",
  LEVEL: "notifyLevels",
};

/** Create a notification, respecting user preferences. Duplicate dedupe keys are ignored. */
export async function notify(
  userId: string,
  n: { type: NotificationType; title: string; body: string; href?: string; dedupeKey?: string },
  settings?: UserSettings | null,
) {
  const prefKey = PREF_BY_TYPE[n.type];
  if (prefKey) {
    const s = settings ?? (await db.userSettings.findUnique({ where: { userId } }));
    if (s && s[prefKey] === false) return;
  }
  try {
    await db.notification.create({ data: { userId, type: n.type, title: n.title, body: n.body, href: n.href, dedupeKey: n.dedupeKey } });
  } catch (e) {
    if ((e as { code?: string }).code !== "P2002") throw e; // unique violation = already notified
  }
}

const lastRun = new Map<string, number>();

/**
 * Generate time-based reminders lazily (on page load, throttled to every 10 minutes per user).
 * Each reminder has a dedupe key so it appears at most once per day/item.
 */
export async function generateReminders(userId: string, enrollmentId: string | null, settings: UserSettings) {
  const now = Date.now();
  if ((lastRun.get(userId) ?? 0) > now - 10 * 60_000) return;
  lastRun.set(userId, now);

  const tz = settings.timezone;
  const today = todayKey(tz);
  const hm = localTimeHM(new Date(), tz);
  const preferredDays = parseJson<number[]>(settings.preferredStudyDays, [0, 1, 2, 3, 4, 5, 6]);
  const pastReminder = hm >= settings.reminderTime;

  const todayMinutes = await db.studySession.aggregate({ where: { userId, localDate: today }, _sum: { durationMinutes: true } });
  const studiedToday = (todayMinutes._sum.durationMinutes ?? 0) > 0 || (await db.dailyCheckin.count({ where: { userId, localDate: today } })) > 0;

  if (pastReminder && !studiedToday && preferredDays.includes(weekdayOfKey(today))) {
    await notify(
      userId,
      { type: "DAILY_REMINDER", title: "Time for English", body: `You haven't studied yet today. Even ${settings.dailyTargetMinutes} minutes keeps the habit alive.`, href: "/sheet#hours", dedupeKey: `daily:${today}` },
      settings,
    );
  }

  if (!studiedToday && hm >= "18:00") {
    const yesterday = shiftDateKey(today, -1);
    const had = await db.studySession.count({ where: { userId, localDate: yesterday } });
    if (had > 0) {
      await notify(
        userId,
        { type: "STREAK", title: "Keep your streak going 🔥", body: "Study today to keep your streak alive.", href: "/sheet#hours", dedupeKey: `streak:${today}` },
        settings,
      );
    }
  }

  const dueVocab = await db.vocabularyItem.count({ where: { userId, deletedAt: null, nextReviewAt: { lte: new Date() } } });
  if (dueVocab > 0) {
    await notify(
      userId,
      { type: "VOCAB_REVIEW", title: `${dueVocab} word${dueVocab > 1 ? "s" : ""} to review`, body: "Your spaced repetition reviews are due.", href: "/spaced-repetition?tab=review", dedupeKey: `vocab:${today}` },
      settings,
    );
  }

  if (enrollmentId) {
    const srDue = await db.trackingCompletion.count({
      where: { userId, enrollmentId, status: { not: "COMPLETED" }, dueAt: { lte: new Date() }, item: { section: { type: "SPACED_REPETITION" } } },
    });
    if (srDue > 0) {
      await notify(
        userId,
        { type: "VOCAB_REVIEW", title: "Spaced repetition review due", body: `${srDue} review cell${srDue > 1 ? "s are" : " is"} due on your Keep-Track Sheet.`, href: "/sheet#spaced-repetition", dedupeKey: `sr:${today}` },
        settings,
      );
    }

    const tomorrow = shiftDateKey(today, 1);
    const tasks = await db.homeworkTask.findMany({
      where: { userId, enrollmentId, status: { not: "COMPLETED" }, dueDate: { lte: tomorrow } },
      take: 10,
    });
    for (const t of tasks) {
      const overdue = t.dueDate! < today;
      await notify(
        userId,
        {
          type: "HOMEWORK",
          title: overdue ? "Homework overdue" : t.dueDate === today ? "Homework due today" : "Homework due tomorrow",
          body: t.title,
          href: "/homework",
          dedupeKey: `hw:${t.id}:${overdue ? "overdue" : t.dueDate}`,
        },
        settings,
      );
    }

  }
}
