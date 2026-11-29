import { describe, expect, it } from "vitest";
import { ORIGINAL_SHEET_SECTIONS, generateCells, normaliseSection } from "./cells";

describe("original Keep-Track Sheet structure", () => {
  const counts = Object.fromEntries(ORIGINAL_SHEET_SECTIONS.map((s) => [s.key, generateCells(s).length]));

  it("has exactly 100 / 36 / 80 / 18 / 33 cells = 267", () => {
    expect(counts).toEqual({ hours: 100, attendance: 36, units: 80, books: 18, "spaced-repetition": 33 });
    expect(Object.values(counts).reduce((a, b) => a + b, 0)).toBe(267);
  });

  it("numbers linear sections 1..N with unique positions", () => {
    for (const s of ORIGINAL_SHEET_SECTIONS.filter((x) => x.rows === 1)) {
      const cells = generateCells(s);
      expect(cells.map((c) => c.number)).toEqual(Array.from({ length: s.cellCount }, (_, i) => i + 1));
      expect(new Set(cells.map((c) => c.position)).size).toBe(cells.length);
    }
  });

  it("keeps the 11 x 3 spaced repetition labels x1, x2, x3", () => {
    const sr = ORIGINAL_SHEET_SECTIONS.find((s) => s.type === "SPACED_REPETITION")!;
    const labels = generateCells(sr).map((c) => c.label);
    expect(labels.slice(0, 11)).toEqual(Array.from({ length: 11 }, (_, i) => `${i + 1} (x1)`));
    expect(labels.slice(11, 22)).toEqual(Array.from({ length: 11 }, (_, i) => `${i + 1} (x2)`));
    expect(labels.slice(22)).toEqual(Array.from({ length: 11 }, (_, i) => `${i + 1} (x3)`));
    expect(generateCells(sr).every((c) => c.row >= 1 && c.row <= 3)).toBe(true);
  });
});

describe("custom sections", () => {
  it("normalises grid cell count to rows x columns", () => {
    const s = normaliseSection({ key: "g", type: "CHECKLIST", title: "Grid", displayOrder: 1, cellCount: 5, rows: 2, columns: 4, numberingStart: 1, labelFormat: "{n}-{r}" });
    expect(s.cellCount).toBe(8);
    expect(generateCells(s).map((c) => c.label)).toEqual(["1-1", "2-1", "3-1", "4-1", "1-2", "2-2", "3-2", "4-2"]);
  });

  it("respects a custom numbering start", () => {
    const cells = generateCells({ cellCount: 3, rows: 1, columns: 3, numberingStart: 10, labelFormat: "#{n}" });
    expect(cells.map((c) => c.label)).toEqual(["#10", "#11", "#12"]);
    expect(cells.map((c) => c.position)).toEqual([1, 2, 3]);
  });
});
