"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { runAction } from "@/lib/action";
import { requireUserAction } from "@/lib/dal/context";

function revalidateNotifications() {
  revalidatePath("/notifications");
  revalidatePath("/", "layout");
}

export async function markNotificationReadAction(id: string) {
  return runAction(async () => {
    const user = await requireUserAction();
    await db.notification.updateMany({ where: { id, userId: user.id, readAt: null }, data: { readAt: new Date() } });
    revalidateNotifications();
  });
}

export async function markNotificationUnreadAction(id: string) {
  return runAction(async () => {
    const user = await requireUserAction();
    await db.notification.updateMany({ where: { id, userId: user.id }, data: { readAt: null } });
    revalidateNotifications();
  });
}

export async function markAllNotificationsReadAction() {
  return runAction(async () => {
    const user = await requireUserAction();
    await db.notification.updateMany({ where: { userId: user.id, readAt: null }, data: { readAt: new Date() } });
    revalidateNotifications();
  }, "All notifications marked as read.");
}

export async function deleteNotificationAction(id: string) {
  return runAction(async () => {
    const user = await requireUserAction();
    await db.notification.deleteMany({ where: { id, userId: user.id } });
    revalidateNotifications();
  }, "Notification deleted.");
}

export async function clearReadNotificationsAction() {
  return runAction(async () => {
    const user = await requireUserAction();
    const res = await db.notification.deleteMany({ where: { userId: user.id, readAt: { not: null } } });
    revalidateNotifications();
    return res.count;
  }, "Read notifications cleared.");
}

function validTimeZone(tz: string) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

const prefsSchema = z.object({
  notifyDaily: z.boolean(),
  notifyVocab: z.boolean(),
  notifyHomework: z.boolean(),
  notifyStreak: z.boolean(),
  notifyLevels: z.boolean(),
  browserNotifications: z.boolean(),
  reminderTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:mm"),
  preferredStudyDays: z.array(z.number().int().min(0).max(6)).max(7),
  timezone: z.string().refine(validTimeZone, "Unknown timezone"),
});

export type NotificationPrefsInput = z.input<typeof prefsSchema>;

export async function updateNotificationPrefsAction(input: NotificationPrefsInput) {
  return runAction(async () => {
    const user = await requireUserAction();
    const { preferredStudyDays, ...rest } = prefsSchema.parse(input);
    const days = JSON.stringify([...new Set(preferredStudyDays)].sort());
    await db.userSettings.upsert({
      where: { userId: user.id },
      create: { userId: user.id, ...rest, preferredStudyDays: days },
      update: { ...rest, preferredStudyDays: days },
    });
    revalidateNotifications();
  }, "Notification preferences saved.");
}
