/**
 * Pure helpers for AI vocabulary generation (prompt + output clean-up). No I/O, so they are unit-tested.
 */

export const AI_MIN_WORDS = 10;
export const AI_MAX_WORDS = 30;
export const CEFR_LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"] as const;
export type CefrLevel = (typeof CEFR_LEVELS)[number];

export const CEFR_LABELS: Record<CefrLevel, string> = {
  A1: "A1 · Beginner",
  A2: "A2 · Elementary",
  B1: "B1 · Intermediate",
  B2: "B2 · Upper-intermediate",
  C1: "C1 · Advanced",
  C2: "C2 · Proficient",
};

export const TOPIC_SUGGESTIONS = ["Travel", "Food & cooking", "Work & office", "Health", "School", "Shopping", "Weather", "Family", "Technology", "Sports", "Environment", "Emotions"];

const POS = new Set(["noun", "verb", "adjective", "adverb", "phrase", "phrasal verb", "idiom", "preposition", "conjunction", "pronoun", "interjection", "collocation"]);

export interface GeneratedWord {
  word: string;
  pronunciation: string | null;
  partOfSpeech: string | null;
  vietnameseMeaning: string | null;
  definition: string | null;
  example: string | null;
}

/** A level code like "A2" or "B1+" maps to its CEFR band; anything else falls back to B1. */
export function toCefr(code: string | null | undefined): CefrLevel {
  const m = code?.toUpperCase().match(/[ABC][12]/);
  return (m?.[0] as CefrLevel) ?? "B1";
}

export function difficultyFor(level: CefrLevel): "EASY" | "MEDIUM" | "HARD" {
  return level.startsWith("A") ? "EASY" : level.startsWith("B") ? "MEDIUM" : "HARD";
}

export function buildVocabularyPrompt(topic: string, level: CefrLevel, count: number, avoid: string[]) {
  const system =
    "You are an experienced English teacher writing vocabulary lists for Vietnamese learners. " +
    "You reply with a single JSON object and nothing else.";
  const user = [
    `Create exactly ${count} English vocabulary items about the topic "${topic}" for a learner at CEFR level ${level}.`,
    "Rules:",
    `- Choose words and short phrases that a ${level} learner should learn next for this topic: useful, common, not too easy, not too hard.`,
    "- No duplicates, no proper nouns, no offensive words.",
    "- pronunciation: IPA between slashes, e.g. /ˈlʌɡ.ɪdʒ/.",
    "- partOfSpeech: one of noun, verb, adjective, adverb, phrase, phrasal verb, idiom, collocation.",
    "- vietnameseMeaning: a short, natural Vietnamese translation.",
    `- definition: a simple English definition a ${level} learner understands (max 15 words).`,
    `- example: one natural example sentence about the topic using the word, suitable for ${level} (max 18 words).`,
    avoid.length ? `- Do NOT include any of these words the learner already knows: ${avoid.join(", ")}.` : "",
    'Return JSON: {"words":[{"word":"","pronunciation":"","partOfSpeech":"","vietnameseMeaning":"","definition":"","example":""}]}',
  ]
    .filter(Boolean)
    .join("\n");
  return { system, user };
}

const clean = (v: unknown, max: number) => {
  if (typeof v !== "string") return null;
  const s = v.replace(/\s+/g, " ").trim();
  return s ? s.slice(0, max) : null;
};

/**
 * Validate and tidy the model's JSON: keep well-formed items, drop duplicates (also against `existing`),
 * normalise the fields, and cap the list at `count`.
 */
export function normalizeGeneratedWords(raw: unknown, count: number, existing: Iterable<string> = []): GeneratedWord[] {
  const list = (raw && typeof raw === "object" && Array.isArray((raw as { words?: unknown }).words) ? (raw as { words: unknown[] }).words : Array.isArray(raw) ? raw : []) as unknown[];
  const seen = new Set([...existing].map((w) => w.trim().toLowerCase()));
  const out: GeneratedWord[] = [];
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const r = item as Record<string, unknown>;
    const word = clean(r.word ?? r.term, 120)?.replace(/^["'“”]+|["'“”.]+$/g, "");
    if (!word || word.length < 2 || seen.has(word.toLowerCase())) continue;
    seen.add(word.toLowerCase());
    let pronunciation = clean(r.pronunciation ?? r.ipa, 120);
    if (pronunciation && !pronunciation.startsWith("/") && !pronunciation.startsWith("[")) pronunciation = `/${pronunciation.replace(/^\/|\/$/g, "")}/`;
    const pos = clean(r.partOfSpeech ?? r.pos, 40)?.toLowerCase().replace(/\.$/, "") ?? null;
    out.push({
      word,
      pronunciation,
      partOfSpeech: pos && POS.has(pos) ? pos : pos ? pos.slice(0, 20) : null,
      vietnameseMeaning: clean(r.vietnameseMeaning ?? r.meaning ?? r.vietnamese, 300),
      definition: clean(r.definition, 500),
      example: clean(r.example, 500),
    });
    if (out.length >= count) break;
  }
  return out;
}
