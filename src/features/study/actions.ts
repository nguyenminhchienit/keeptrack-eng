"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { runAction } from "@/lib/action";
import { requireEnrollmentAction } from "@/lib/dal/context";
import { DATE_KEY_RE, todayKey } from "@/lib/dates";
import { MOODS } from "@/lib/constants";
import { loadDayActivity } from "./calendar-data";

const optText = (max: number) => z.string().trim().max(max).optional().nullable().transform((v) => (v ? v : null));

export async function checkInAction(input: { mood?: string | null; note?: string | null }) {
  return runAction(async () => {
    const { user, enrollment, timezone } = await requireEnrollmentAction();
    const data = z.object({ mood: z.enum(MOODS).optional().nullable(), note: optText(500) }).parse(input);
    const localDate = todayKey(timezone);
    await db.dailyCheckin.upsert({
      where: { userId_localDate: { userId: user.id, localDate } },
      create: { userId: user.id, enrollmentId: enrollment.id, localDate, mood: data.mood ?? null, note: data.note },
      update: { mood: data.mood ?? null, note: data.note },
    });
    revalidatePath("/dashboard");
    revalidatePath("/calendar");
  }, "Checked in for today. Keep it up!");
}

export async function getDayActivityAction(date: string) {
  return runAction(async () => {
    const { user, enrollment, timezone } = await requireEnrollmentAction();
    const key = z.string().regex(DATE_KEY_RE).parse(date);
    return loadDayActivity(user.id, enrollment.id, timezone, key);
  });
}
