// Pure helpers that turn a section definition into its numbered tracking cells.
// Shared by the database seed and the admin template editor so numbering has one source of truth.

import type { SectionType } from "../constants";

export interface SectionDefinition {
  key: string;
  type: SectionType;
  title: string;
  description?: string | null;
  displayOrder: number;
  cellCount: number;
  rows: number;
  columns: number;
  numberingStart: number;
  labelFormat: string;
  config?: Record<string, unknown>;
  completionPercent?: number;
}

export interface CellDefinition {
  number: number;
  row: number;
  position: number;
  label: string;
}

export function formatCellLabel(format: string, n: number, row: number): string {
  return format.replaceAll("{n}", String(n)).replaceAll("{r}", String(row));
}

/**
 * Generate cells for a section.
 * - rows === 1: a linear sequence numbered numberingStart .. numberingStart + cellCount - 1.
 * - rows > 1: a grid of `rows` x `columns`; each row restarts numbering at numberingStart
 *   (e.g. spaced repetition "1 (x1) … 11 (x1)", "1 (x2) … 11 (x2)").
 */
export function generateCells(def: Pick<SectionDefinition, "cellCount" | "rows" | "columns" | "numberingStart" | "labelFormat">): CellDefinition[] {
  const cells: CellDefinition[] = [];
  if (def.rows > 1) {
    let position = 1;
    for (let r = 1; r <= def.rows; r++) {
      for (let c = 0; c < def.columns; c++) {
        const n = def.numberingStart + c;
        cells.push({ number: n, row: r, position: position++, label: formatCellLabel(def.labelFormat, n, r) });
      }
    }
    return cells;
  }
  for (let i = 0; i < def.cellCount; i++) {
    const n = def.numberingStart + i;
    cells.push({ number: n, row: 1, position: i + 1, label: formatCellLabel(def.labelFormat, n, 1) });
  }
  return cells;
}

/** Normalise cellCount for grid sections so cellCount always equals rows x columns. */
export function normaliseSection<T extends SectionDefinition>(def: T): T {
  if (def.rows > 1) return { ...def, cellCount: def.rows * def.columns };
  return def;
}

export const SPACED_REPETITION_DEFAULT_INTERVALS = [1, 3, 7];

/** The original A2 "MY KEEP-TRACK SHEET" structure: 100 + 36 + 80 + 18 + 33 = 267 cells. */
export const ORIGINAL_SHEET_SECTIONS: SectionDefinition[] = [
  {
    key: "hours",
    type: "HOURS",
    title: "Self-study hours",
    description: "Each cell is one completed hour of English self-study.",
    displayOrder: 1,
    cellCount: 100,
    rows: 1,
    columns: 20,
    numberingStart: 1,
    labelFormat: "{n}",
  },
  {
    key: "attendance",
    type: "ATTENDANCE",
    title: "Days of attendance",
    description: "One cell per class session.",
    displayOrder: 2,
    cellCount: 36,
    rows: 1,
    columns: 12,
    numberingStart: 1,
    labelFormat: "{n}",
  },
  {
    key: "units",
    type: "UNITS",
    title: "RESTA homework units",
    description: "One cell per homework unit.",
    displayOrder: 3,
    cellCount: 80,
    rows: 1,
    columns: 20,
    numberingStart: 1,
    labelFormat: "{n}",
  },
  {
    key: "books",
    type: "BOOKS",
    title: "Books",
    description: "One cell per book read.",
    displayOrder: 4,
    cellCount: 18,
    rows: 1,
    columns: 9,
    numberingStart: 1,
    labelFormat: "{n}",
  },
  {
    key: "spaced-repetition",
    type: "SPACED_REPETITION",
    title: "Spaced repetition",
    description: "Review each batch three times: x1, x2 and x3.",
    displayOrder: 5,
    cellCount: 33,
    rows: 3,
    columns: 11,
    numberingStart: 1,
    labelFormat: "{n} (x{r})",
    config: { intervals: SPACED_REPETITION_DEFAULT_INTERVALS },
  },
];
