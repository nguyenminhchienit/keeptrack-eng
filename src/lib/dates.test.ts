import { describe, expect, it } from "vitest";
import { computeStreaks, dateKeyToInstant, localDateKey, shiftDateKey } from "./dates";

describe("computeStreaks", () => {
  it("counts the current streak back from today", () => {
    expect(computeStreaks(["2026-11-27", "2026-11-28", "2026-11-29"], "2026-11-29")).toEqual({ current: 3, longest: 3 });
  });
  it("keeps the streak alive when today has no activity yet", () => {
    expect(computeStreaks(["2026-11-27", "2026-11-28"], "2026-11-29").current).toBe(2);
  });
  it("breaks after a missed day and tracks the longest run", () => {
    const r = computeStreaks(["2026-10-01", "2026-10-02", "2026-10-03", "2026-10-04", "2026-11-28"], "2026-11-30");
    expect(r).toEqual({ current: 0, longest: 4 });
  });
  it("handles month and year boundaries", () => {
    expect(computeStreaks(["2025-12-31", "2026-01-01"], "2026-01-01").current).toBe(2);
  });
});

describe("timezone helpers", () => {
  it("shifts date keys across months", () => {
    expect(shiftDateKey("2026-02-28", 1)).toBe("2026-03-01");
    expect(shiftDateKey("2026-03-01", -1)).toBe("2026-02-28");
  });
  it("maps a local date + time to the right instant", () => {
    const t = dateKeyToInstant("2026-11-29", "Asia/Ho_Chi_Minh", "08:30");
    expect(t.toISOString()).toBe("2026-11-29T01:30:00.000Z");
    expect(localDateKey(t, "Asia/Ho_Chi_Minh")).toBe("2026-11-29");
  });
  it("round-trips noon for far-off timezones", () => {
    for (const tz of ["Pacific/Kiritimati", "Pacific/Pago_Pago", "America/New_York", "UTC"]) {
      expect(localDateKey(dateKeyToInstant("2026-06-15", tz), tz)).toBe("2026-06-15");
    }
  });
});
