import { ActionError } from "@/lib/action";

/**
 * Free-tier friendly, in-memory rate limit per user and bucket (per server instance).
 * Throws an ActionError with a friendly message once `max` calls happened inside the window.
 */
const WINDOW_MS = 60 * 60 * 1000;
const usage = new Map<string, number[]>();

export function takeAiQuota(bucket: string, userId: string, max: number, what: string) {
  const key = `${bucket}:${userId}`;
  const now = Date.now();
  const recent = (usage.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= max) {
    const mins = Math.ceil((WINDOW_MS - (now - recent[0]!)) / 60_000);
    throw new ActionError(`You've used ${max} ${what} this hour. Try again in ${mins} min.`);
  }
  recent.push(now);
  usage.set(key, recent);
}
