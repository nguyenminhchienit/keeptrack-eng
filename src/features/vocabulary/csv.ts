// Minimal RFC 4180 CSV parsing/serialisation for vocabulary import/export (pure).

export const VOCAB_CSV_COLUMNS = [
  "word",
  "pronunciation",
  "partOfSpeech",
  "definition",
  "vietnameseMeaning",
  "example",
  "synonyms",
  "antonyms",
  "tags",
  "difficulty",
] as const;
export type VocabCsvColumn = (typeof VOCAB_CSV_COLUMNS)[number];
export type VocabCsvRow = Partial<Record<VocabCsvColumn, string>>;

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  const src = text.replace(/^﻿/, "");
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else inQuotes = false;
      } else field += ch;
      continue;
    }
    if (ch === '"') inQuotes = true;
    else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += ch;
  }
  if (field !== "" || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

const HEADER_ALIASES: Record<string, VocabCsvColumn> = {
  word: "word",
  phrase: "word",
  pronunciation: "pronunciation",
  ipa: "pronunciation",
  partofspeech: "partOfSpeech",
  pos: "partOfSpeech",
  definition: "definition",
  englishdefinition: "definition",
  vietnamesemeaning: "vietnameseMeaning",
  vietnamese: "vietnameseMeaning",
  meaning: "vietnameseMeaning",
  example: "example",
  examplesentence: "example",
  synonyms: "synonyms",
  antonyms: "antonyms",
  tags: "tags",
  difficulty: "difficulty",
};

/** Parse CSV text into vocabulary rows. A header row is detected by a first cell named "word". */
export function parseVocabularyCsv(text: string): VocabCsvRow[] {
  const rows = parseCsv(text);
  if (!rows.length) return [];
  const first = rows[0]!.map((c) => c.trim().toLowerCase().replace(/[^a-z]/g, ""));
  const hasHeader = first[0] === "word" || first[0] === "phrase";
  const columns: (VocabCsvColumn | null)[] = hasHeader ? first.map((h) => HEADER_ALIASES[h] ?? null) : [...VOCAB_CSV_COLUMNS];
  return (hasHeader ? rows.slice(1) : rows).map((cells) => {
    const out: VocabCsvRow = {};
    columns.forEach((col, i) => {
      const v = cells[i]?.trim();
      if (col && v) out[col] = v;
    });
    return out;
  });
}

function escapeCell(value: unknown): string {
  const s = value === null || value === undefined ? "" : String(value);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(header: readonly string[], rows: unknown[][]): string {
  return [header, ...rows].map((r) => r.map(escapeCell).join(",")).join("\r\n");
}
