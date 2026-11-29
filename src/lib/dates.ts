// Timezone-aware date helpers. "Local dates" are YYYY-MM-DD strings in the user's timezone.
import { addDays, format, parseISO } from "date-fns";

export function localDateKey(date: Date, timeZone: string): string {
  // en-CA formats as YYYY-MM-DD
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

export function todayKey(timeZone: string): string {
  return localDateKey(new Date(), timeZone);
}

export function localTimeHM(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hour12: false }).format(date);
}

/** Shift a YYYY-MM-DD key by n days (calendar arithmetic, timezone independent). */
export function shiftDateKey(key: string, days: number): string {
  return format(addDays(parseISO(key), days), "yyyy-MM-dd");
}

export function dateKeyRange(fromKey: string, toKey: string): string[] {
  const out: string[] = [];
  let cur = fromKey;
  let guard = 0;
  while (cur <= toKey && guard++ < 4000) {
    out.push(cur);
    cur = shiftDateKey(cur, 1);
  }
  return out;
}

export function weekdayOfKey(key: string): number {
  return parseISO(key).getDay();
}

/** Current streak counts back from today; if today has no activity yet, yesterday keeps the streak alive. */
export function computeStreaks(activeKeys: Iterable<string>, today: string): { current: number; longest: number } {
  const set = new Set(activeKeys);
  let current = 0;
  let cursor = set.has(today) ? today : shiftDateKey(today, -1);
  while (set.has(cursor)) {
    current++;
    cursor = shiftDateKey(cursor, -1);
  }
  const sorted = [...set].sort();
  let longest = 0;
  let run = 0;
  let prev: string | null = null;
  for (const k of sorted) {
    run = prev && shiftDateKey(prev, 1) === k ? run + 1 : 1;
    longest = Math.max(longest, run);
    prev = k;
  }
  return { current, longest: Math.max(longest, current) };
}

export function formatDateKey(key: string, pattern = "MMM d, yyyy"): string {
  return format(parseISO(key), pattern);
}

function tzOffsetMs(instant: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(instant);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return asUtc - instant.getTime();
}

/** The instant for a wall-clock time (default noon) on a local date in a timezone. */
export function dateKeyToInstant(key: string, timeZone: string, time = "12:00"): Date {
  const [y, m, d] = key.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  const guess = Date.UTC(y!, m! - 1, d!, hh!, mm!);
  const offset = tzOffsetMs(new Date(guess), timeZone);
  return new Date(guess - offset);
}

export const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;
