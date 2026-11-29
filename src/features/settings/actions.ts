"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { z } from "zod";
import { db } from "@/lib/db";
import { runAction } from "@/lib/action";
import { requireUserAction } from "@/lib/dal/context";
import { hashToken } from "@/lib/auth/crypto";
import { SESSION_COOKIE } from "@/lib/auth/session";

const optText = (max: number) => z.string().trim().max(max).optional().nullable().transform((v) => (v ? v : null));

const profileSchema = z.object({
  fullName: z.string().trim().min(2, "Please enter your name").max(80),
  className: optText(80),
  bio: optText(500),
  avatarUrl: optText(500).refine((v) => !v || v.startsWith("/uploads/") || /^https?:\/\//.test(v), "Avatar must be an uploaded image or an http(s) URL"),
});

export async function updateProfileAction(input: z.input<typeof profileSchema>) {
  return runAction(async () => {
    const user = await requireUserAction();
    const data = profileSchema.parse(input);
    await db.profile.upsert({ where: { userId: user.id }, create: { userId: user.id, ...data }, update: data });
    revalidatePath("/", "layout");
  }, "Profile saved.");
}

function validTimeZone(tz: string) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

const themeSchema = z.enum(["light", "dark", "system"]);

const preferencesSchema = z.object({
  theme: themeSchema,
  timezone: z.string().refine(validTimeZone, "Unknown timezone"),
  dailyTargetMinutes: z.coerce.number().int().min(5, "At least 5 minutes").max(720, "At most 12 hours"),
});

export type PreferencesInput = z.input<typeof preferencesSchema>;

export async function updatePreferencesAction(input: PreferencesInput) {
  return runAction(async () => {
    const user = await requireUserAction();
    const data = preferencesSchema.parse(input);
    await db.userSettings.upsert({ where: { userId: user.id }, create: { userId: user.id, ...data }, update: data });
    revalidatePath("/", "layout");
  }, "Preferences saved.");
}

/** Persist the theme choice (used by the topbar theme toggle and settings). */
export async function setThemePreferenceAction(theme: "light" | "dark" | "system") {
  return runAction(async () => {
    const user = await requireUserAction();
    const value = themeSchema.parse(theme);
    await db.userSettings.upsert({ where: { userId: user.id }, create: { userId: user.id, theme: value }, update: { theme: value } });
  });
}

/** Sign out every session except the current one. */
export async function signOutOtherSessionsAction() {
  return runAction(async () => {
    const user = await requireUserAction();
    const token = (await cookies()).get(SESSION_COOKIE)?.value;
    const res = await db.authSession.deleteMany({
      where: { userId: user.id, ...(token ? { tokenHash: { not: hashToken(token) } } : {}) },
    });
    revalidatePath("/settings");
    return res.count;
  }, "Signed out of all other devices.");
}
