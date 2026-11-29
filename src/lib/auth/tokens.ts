import "server-only";
import { db } from "@/lib/db";
import { generateToken, hashToken } from "./crypto";

export type TokenType = "EMAIL_VERIFY" | "PASSWORD_RESET";

export async function issueToken(userId: string, type: TokenType, ttlMinutes: number): Promise<string> {
  await db.authToken.deleteMany({ where: { userId, type, usedAt: null } });
  const token = generateToken();
  await db.authToken.create({
    data: { userId, type, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + ttlMinutes * 60_000) },
  });
  return token;
}

/** Validates and consumes a token. Returns the userId or null. */
export async function consumeToken(token: string, type: TokenType): Promise<string | null> {
  const record = await db.authToken.findUnique({ where: { tokenHash: hashToken(token) } });
  if (!record || record.type !== type || record.usedAt || record.expiresAt < new Date()) return null;
  await db.authToken.update({ where: { id: record.id }, data: { usedAt: new Date() } });
  return record.userId;
}
