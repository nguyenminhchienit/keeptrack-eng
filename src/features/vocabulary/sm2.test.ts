import { describe, expect, it } from "vitest";
import { DEFAULT_EASE, MIN_EASE, formatInterval, isMastered, nextEase, previewIntervals, schedule, type Sm2State } from "./sm2";
import { REVIEW_RATINGS } from "@/lib/constants";

const fresh: Sm2State = { easeFactor: DEFAULT_EASE, intervalDays: 0, repetitions: 0, lapses: 0 };

describe("nextEase", () => {
  it("follows the classic SM-2 deltas", () => {
    expect(nextEase(2.5, 5)).toBeCloseTo(2.6);
    expect(nextEase(2.5, 4)).toBeCloseTo(2.5);
    expect(nextEase(2.5, 3)).toBeCloseTo(2.36);
    expect(nextEase(2.5, 1)).toBeCloseTo(1.96);
  });
  it("never drops below 1.3", () => {
    expect(nextEase(1.3, 1)).toBe(MIN_EASE);
    expect(nextEase(1.35, 3)).toBe(MIN_EASE);
  });
});

describe("schedule", () => {
  it("schedules a new card", () => {
    expect(schedule(fresh, "GOOD")).toEqual({ easeFactor: 2.5, intervalDays: 1, repetitions: 1, lapses: 0 });
    expect(schedule(fresh, "EASY").intervalDays).toBe(3);
    expect(schedule(fresh, "HARD").intervalDays).toBe(1);
  });

  it("uses 6 days for the second successful Good review", () => {
    const s1 = schedule(fresh, "GOOD");
    expect(schedule(s1, "GOOD").intervalDays).toBe(6);
  });

  it("multiplies by ease factor after the second review", () => {
    const s2 = schedule(schedule(fresh, "GOOD"), "GOOD");
    const s3 = schedule(s2, "GOOD");
    expect(s3.intervalDays).toBe(15); // 6 × 2.5
    expect(s3.repetitions).toBe(3);
  });

  it("resets repetitions and counts a lapse on Again", () => {
    const s2 = schedule(schedule(fresh, "GOOD"), "GOOD");
    const lapsed = schedule(s2, "AGAIN");
    expect(lapsed.repetitions).toBe(0);
    expect(lapsed.intervalDays).toBe(1);
    expect(lapsed.lapses).toBe(1);
    expect(lapsed.easeFactor).toBeLessThan(s2.easeFactor);
  });

  it("keeps Again < Hard <= Good < Easy for many states", () => {
    const states: Sm2State[] = [fresh];
    let s = fresh;
    for (let i = 0; i < 8; i++) {
      s = schedule(s, i % 3 === 0 ? "HARD" : "GOOD");
      states.push(s);
    }
    states.push({ easeFactor: 1.3, intervalDays: 40, repetitions: 5, lapses: 2 });
    for (const st of states) {
      const p = previewIntervals(st);
      expect(p.AGAIN).toBeLessThan(p.HARD + (st.repetitions === 0 ? 1 : 0));
      expect(p.HARD).toBeLessThanOrEqual(p.GOOD);
      expect(p.GOOD).toBeLessThan(p.EASY);
    }
  });

  it("caps intervals at 10 years", () => {
    const s = schedule({ easeFactor: 2.5, intervalDays: 3000, repetitions: 10, lapses: 0 }, "EASY");
    expect(s.intervalDays).toBe(3650);
  });

  it("supports every rating", () => {
    for (const r of REVIEW_RATINGS) expect(schedule(fresh, r).intervalDays).toBeGreaterThanOrEqual(1);
  });
});

describe("helpers", () => {
  it("formats intervals", () => {
    expect(formatInterval(1)).toBe("1d");
    expect(formatInterval(45)).toBe("2mo");
    expect(formatInterval(730)).toBe("2y");
  });
  it("detects mastered words", () => {
    expect(isMastered(21)).toBe(true);
    expect(isMastered(20)).toBe(false);
  });
});
