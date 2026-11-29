// SM-2 based scheduler (pure — safe for client and server).
//
// Ratings map to SM-2 quality: AGAIN=1, HARD=3, GOOD=4, EASY=5.
// Ease factor update (classic SM-2): EF' = EF + (0.1 - (5-q)(0.08 + (5-q)0.02)), floor 1.3.
//   → Easy +0.10, Good ±0, Hard −0.14, Again −0.54.
// Intervals (days):
//   Again            → repetitions reset to 0, interval 1, lapse counted.
//   first review     → Hard 1, Good 1, Easy 3
//   second review    → Hard 3, Good 6, Easy 8
//   later reviews    → Hard  max(prev+1, prev×1.2)
//                      Good  max(prev+1, prev×EF')
//                      Easy  max(good+1, prev×EF'×1.3)
// Guarantees Again ≤ Hard ≤ Good < Easy for every state.

import type { ReviewRating } from "@/lib/constants";

export interface Sm2State {
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
  lapses: number;
}

export const MIN_EASE = 1.3;
export const DEFAULT_EASE = 2.5;
export const MAX_INTERVAL = 3650;
export const MASTERED_INTERVAL = 21;

export const RATING_QUALITY: Record<ReviewRating, number> = { AGAIN: 1, HARD: 3, GOOD: 4, EASY: 5 };

export function nextEase(ease: number, quality: number): number {
  const q = 5 - quality;
  const updated = ease + (0.1 - q * (0.08 + q * 0.02));
  return Math.max(MIN_EASE, Math.round(updated * 100) / 100);
}

export function schedule(state: Sm2State, rating: ReviewRating): Sm2State {
  const quality = RATING_QUALITY[rating];
  const ease = nextEase(state.easeFactor || DEFAULT_EASE, quality);
  if (rating === "AGAIN") {
    return { easeFactor: ease, intervalDays: 1, repetitions: 0, lapses: state.lapses + 1 };
  }
  const prev = Math.max(1, state.intervalDays);
  let interval: number;
  if (state.repetitions <= 0) {
    interval = rating === "EASY" ? 3 : 1;
  } else if (state.repetitions === 1) {
    interval = rating === "HARD" ? 3 : rating === "GOOD" ? 6 : 8;
  } else {
    const good = Math.max(prev + 1, Math.round(prev * ease));
    if (rating === "HARD") interval = Math.max(prev + 1, Math.round(prev * 1.2));
    else if (rating === "GOOD") interval = good;
    else interval = Math.max(good + 1, Math.round(prev * ease * 1.3));
  }
  return {
    easeFactor: ease,
    intervalDays: Math.min(MAX_INTERVAL, interval),
    repetitions: state.repetitions + 1,
    lapses: state.lapses,
  };
}

/** The interval each rating would produce, for showing on the buttons before answering. */
export function previewIntervals(state: Sm2State): Record<ReviewRating, number> {
  return {
    AGAIN: schedule(state, "AGAIN").intervalDays,
    HARD: schedule(state, "HARD").intervalDays,
    GOOD: schedule(state, "GOOD").intervalDays,
    EASY: schedule(state, "EASY").intervalDays,
  };
}

export function formatInterval(days: number): string {
  if (days < 1) return "<1d";
  if (days < 30) return `${days}d`;
  if (days < 365) return `${Math.round(days / 30)}mo`;
  return `${(days / 365).toFixed(1).replace(/\.0$/, "")}y`;
}

export function isMastered(intervalDays: number): boolean {
  return intervalDays >= MASTERED_INTERVAL;
}
