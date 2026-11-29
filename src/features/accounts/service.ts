import "server-only";
import { randomInt } from "node:crypto";
import { z } from "zod";
import { db } from "@/lib/db";
import { ActionError } from "@/lib/action";
import { hashPassword } from "@/lib/auth/crypto";
import { appUrl, sendEmail } from "@/lib/auth/mailer";
import { DEFAULT_MOTIVATIONS, ROLE_LABELS, type Role } from "@/lib/constants";

// Self-registration is disabled: every account is created here by a teacher or an administrator.

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789"; // no look-alike characters

/** A readable temporary password that satisfies the password policy (letters + digits). */
export function generateTempPassword(length = 10): string {
  let out = "";
  for (let i = 0; i < length - 2; i++) out += ALPHABET[randomInt(ALPHABET.length)];
  return `${out}${randomInt(10)}${"abcdefghjkmnpqrstuvwxyz"[randomInt(23)]}`;
}

export const newAccountSchema = z.object({
  fullName: z.string().trim().min(2, "Enter the person's name").max(80),
  email: z.string().trim().toLowerCase().email("Enter a valid email"),
  className: z.string().trim().max(80).optional().nullable(),
});

export async function createAccount(input: z.input<typeof newAccountSchema>, role: Role, createdById: string) {
  const data = newAccountSchema.parse(input);
  if (await db.user.findUnique({ where: { email: data.email } })) {
    throw new ActionError("An account with this email already exists. Add the existing account instead.");
  }
  const tempPassword = generateTempPassword();
  const user = await db.user.create({
    data: {
      email: data.email,
      passwordHash: await hashPassword(tempPassword),
      role,
      mustChangePassword: true,
      createdById,
      profile: { create: { fullName: data.fullName, className: data.className || null } },
      settings: { create: {} },
      motivations: role === "USER" ? { create: DEFAULT_MOTIVATIONS.map((text, i) => ({ text, displayOrder: i })) } : undefined,
    },
  });
  await sendEmail(
    user.email,
    "Your KeepTrack English account",
    `Hello ${data.fullName},\n\nA ${ROLE_LABELS[role].toLowerCase()} account has been created for you on KeepTrack English.\n\nSign in: ${appUrl("/login")}\nEmail: ${user.email}\nTemporary password: ${tempPassword}\n\nYou'll be asked to choose a new password the first time you sign in.`,
  );
  return { user, tempPassword };
}

/** Issue a new temporary password and sign the user out everywhere. */
export async function resetToTempPassword(userId: string) {
  const tempPassword = generateTempPassword();
  await db.$transaction([
    db.user.update({ where: { id: userId }, data: { passwordHash: await hashPassword(tempPassword), mustChangePassword: true } }),
    db.authSession.deleteMany({ where: { userId } }),
  ]);
  return tempPassword;
}
