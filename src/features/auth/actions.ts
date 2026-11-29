"use server";

// Self-registration is disabled: accounts are created by teachers (My Classes) and administrators.

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { z } from "zod";
import { db } from "@/lib/db";
import { ActionError, runAction, type ActionResult } from "@/lib/action";
import { hashPassword, verifyPassword } from "@/lib/auth/crypto";
import { createSession, destroyAllSessions, destroySession, getSessionUser } from "@/lib/auth/session";
import { consumeToken, issueToken } from "@/lib/auth/tokens";
import { appUrl, sendEmail } from "@/lib/auth/mailer";
import { rateLimit } from "@/lib/auth/rate-limit";
import { getRegistrationSettings } from "@/features/admin/settings";

const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(128)
  .regex(/[A-Za-z]/, "Password must contain a letter")
  .regex(/[0-9]/, "Password must contain a number");

async function clientKey(prefix: string) {
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? h.get("x-real-ip") ?? "local";
  return `${prefix}:${ip}`;
}

async function sendVerificationEmail(userId: string, email: string) {
  const token = await issueToken(userId, "EMAIL_VERIFY", 60 * 24);
  await sendEmail(
    email,
    "Verify your KeepTrack English account",
    `Welcome to KeepTrack English!\n\nConfirm your email address by opening this link:\n${appUrl(`/verify-email?token=${token}`)}\n\nThe link expires in 24 hours.`,
  );
}

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email"),
  password: z.string().min(1, "Enter your password"),
  next: z.string().optional(),
});

export async function loginAction(input: z.input<typeof loginSchema>): Promise<ActionResult> {
  let next = "/dashboard";
  const result = await runAction(async () => {
    const data = loginSchema.parse(input);
    if (!rateLimit(await clientKey(`login:${data.email}`), 8, 15 * 60_000)) {
      throw new ActionError("Too many sign-in attempts. Please wait 15 minutes.");
    }
    const user = await db.user.findUnique({ where: { email: data.email } });
    const ok = user ? await verifyPassword(data.password, user.passwordHash) : false;
    if (!user || !ok) throw new ActionError("Incorrect email or password.");
    if (!user.isActive) throw new ActionError("This account has been deactivated. Contact an administrator.");
    const reg = await getRegistrationSettings();
    if (reg.requireEmailVerification && !user.emailVerifiedAt && user.role !== "ADMIN") {
      await sendVerificationEmail(user.id, user.email);
      throw new ActionError("Please verify your email first. We sent you a new verification link.");
    }
    await createSession(user.id);
    if (data.next && data.next.startsWith("/") && !data.next.startsWith("//")) next = data.next;
  });
  if (result.ok) redirect(next);
  return result;
}

export async function logoutAction() {
  await destroySession();
  redirect("/login");
}

export async function resendVerificationAction(): Promise<ActionResult> {
  return runAction(async () => {
    const user = await getSessionUser();
    if (!user) throw new ActionError("Please sign in.");
    if (user.emailVerifiedAt) throw new ActionError("Your email is already verified.");
    if (!rateLimit(`verify:${user.id}`, 3, 60 * 60_000)) throw new ActionError("Please wait before requesting another email.");
    await sendVerificationEmail(user.id, user.email);
  }, "Verification email sent. Check your inbox.");
}

export async function verifyEmailToken(token: string): Promise<boolean> {
  const userId = await consumeToken(token, "EMAIL_VERIFY");
  if (!userId) return false;
  await db.user.update({ where: { id: userId }, data: { emailVerifiedAt: new Date() } });
  return true;
}

export async function forgotPasswordAction(input: { email: string }): Promise<ActionResult> {
  return runAction(async () => {
    const email = z.string().trim().toLowerCase().email("Enter a valid email").parse(input.email);
    if (!rateLimit(await clientKey(`forgot:${email}`), 3, 60 * 60_000)) throw new ActionError("Too many requests. Try again later.");
    const user = await db.user.findUnique({ where: { email } });
    // Always respond the same way to avoid account enumeration.
    if (user && user.isActive) {
      const token = await issueToken(user.id, "PASSWORD_RESET", 60);
      await sendEmail(
        email,
        "Reset your KeepTrack English password",
        `We received a request to reset your password.\n\nChoose a new password here:\n${appUrl(`/reset-password?token=${token}`)}\n\nThe link expires in 1 hour. If you didn't request this, you can ignore this email.`,
      );
    }
  }, "If an account exists for that email, a reset link is on its way.");
}

export async function resetPasswordAction(input: { token: string; password: string }): Promise<ActionResult> {
  const result = await runAction(async () => {
    const password = passwordSchema.parse(input.password);
    const userId = await consumeToken(input.token, "PASSWORD_RESET");
    if (!userId) throw new ActionError("This reset link is invalid or has expired.");
    await db.user.update({ where: { id: userId }, data: { passwordHash: await hashPassword(password), mustChangePassword: false } });
    await destroyAllSessions(userId);
  });
  if (result.ok) redirect("/login?reset=1");
  return result;
}

export async function changePasswordAction(input: { current: string; next: string }): Promise<ActionResult> {
  return runAction(async () => {
    const user = await getSessionUser();
    if (!user) throw new ActionError("Please sign in.");
    const next = passwordSchema.parse(input.next);
    if (!(await verifyPassword(input.current, user.passwordHash))) throw new ActionError("Current password is incorrect.");
    if (input.current === input.next) throw new ActionError("Choose a password different from the current one.");
    await db.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(next), mustChangePassword: false } });
    await db.authSession.deleteMany({ where: { userId: user.id } });
    await createSession(user.id);
  }, "Password updated.");
}
