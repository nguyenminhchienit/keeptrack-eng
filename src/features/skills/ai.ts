// Prompts and output checks for the listening, reading and speaking practice (Groq JSON mode).
import { CEFR_LABELS, type CefrLevel } from "@/features/vocabulary/ai";
import type { ExplainLanguage } from "@/features/practice/ai";
import type { PracticeSentence } from "./bank";

export const LISTENING_SET_SIZE = 6;
export const SPEAKING_MAX_CHARS = 2000;

const str = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const key = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

const SENTENCE_LENGTH: Record<CefrLevel, string> = {
  A1: "5–9 words",
  A2: "7–12 words",
  B1: "9–15 words",
  B2: "11–18 words",
  C1: "13–22 words",
  C2: "15–26 words",
};

// ── Listening (dictation) ────────────────────────────────

export function buildListeningSetPrompt(level: CefrLevel, count: number, topic: string | null, avoid: string[]) {
  return {
    system:
      "You write sentences for English dictation practice. Natural, everyday spoken English that a native speaker would really say, " +
      "clearly pronounceable when read aloud by a text-to-speech voice. Reply with a JSON object only.",
    user: [
      `Write ${count} different English sentences at CEFR ${level} (${CEFR_LABELS[level]}), each ${SENTENCE_LENGTH[level]}.`,
      topic ? `Topic: ${topic}.` : "Mix everyday topics (daily life, work, travel, feelings, plans, opinions).",
      `Use grammar and vocabulary typical of ${level}. No names that are hard to spell, no abbreviations, no numbers over 100, no quotes or brackets.`,
      "Give each a natural Vietnamese translation.",
      avoid.length ? `Do not repeat any of these:\n${avoid.map((s) => `- ${s}`).join("\n")}` : "",
      'JSON shape: {"items":[{"en":"…","vi":"…"}]}',
    ]
      .filter(Boolean)
      .join("\n"),
  };
}

export function normalizeListeningSet(raw: unknown, count: number, avoid: string[] = []): PracticeSentence[] {
  const list = raw && typeof raw === "object" && Array.isArray((raw as { items?: unknown }).items) ? ((raw as { items: unknown[] }).items) : [];
  const seen = new Set(avoid.map(key));
  const out: PracticeSentence[] = [];
  for (const it of list) {
    const o = (it ?? {}) as Record<string, unknown>;
    const en = str(o.en, 220);
    const vi = str(o.vi, 260);
    const words = en.split(" ").length;
    if (!en || !vi || words < 3 || words > 32 || /[()"[\]{}<>]/.test(en) || seen.has(key(en))) continue;
    seen.add(key(en));
    out.push({ en, vi });
    if (out.length >= count) break;
  }
  return out;
}

// ── Reading ──────────────────────────────────────────────

const PASSAGE_WORDS: Record<CefrLevel, string> = {
  A1: "70–100",
  A2: "100–140",
  B1: "150–200",
  B2: "200–260",
  C1: "250–320",
  C2: "300–360",
};

export interface GlossaryWord {
  word: string;
  pronunciation: string;
  partOfSpeech: string;
  vi: string;
  definition: string;
}

export interface ReadingQuestion {
  question: string;
  options: string[];
  answer: number;
  explanation: string;
}

export interface ReadingPassage {
  title: string;
  paragraphs: string[];
  glossary: GlossaryWord[];
  questions: ReadingQuestion[];
}

export function buildReadingPrompt(level: CefrLevel, topic: string | null, lang: ExplainLanguage) {
  const explain = lang === "vi" ? "in Vietnamese" : "in simple English";
  return {
    system:
      "You are an experienced English teacher writing graded reading practice. The text must be original, accurate and interesting, " +
      "written strictly at the requested CEFR level. Reply with a JSON object only.",
    user: [
      `Write an original reading text at CEFR ${level} (${CEFR_LABELS[level]}), ${PASSAGE_WORDS[level]} words, in 2–4 paragraphs.`,
      topic ? `Topic: ${topic}.` : "Choose an engaging everyday or general-interest topic (a short story, an article or a blog post).",
      "Give it a short title.",
      `Pick 6 useful words or short phrases from the text that a ${level} learner may not know. Copy each exactly as it appears in the text.`,
      "For each give the IPA, part of speech, a Vietnamese meaning and a short English definition.",
      `Write 5 multiple-choice comprehension questions (4 options each, exactly one correct) that test understanding of the text, not general knowledge. Mix main idea, detail and vocabulary-in-context questions. Explain each answer ${explain} in one sentence.`,
      'JSON shape: {"title":"…","paragraphs":["…"],"glossary":[{"word":"…","pronunciation":"/…/","partOfSpeech":"noun","vi":"…","definition":"…"}],' +
        '"questions":[{"question":"…","options":["…","…","…","…"],"answer":0,"explanation":"…"}]}',
    ]
      .filter(Boolean)
      .join("\n"),
  };
}

export function normalizeReading(raw: unknown): ReadingPassage | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const paragraphs = (Array.isArray(r.paragraphs) ? r.paragraphs : typeof r.passage === "string" ? r.passage.split(/\n\s*\n/) : [])
    .map((p) => str(p, 1600))
    .filter(Boolean)
    .slice(0, 6);
  const text = paragraphs.join(" ").toLowerCase();
  if (paragraphs.length === 0 || text.split(" ").length < 40) return null;

  const seen = new Set<string>();
  const glossary = (Array.isArray(r.glossary) ? r.glossary : [])
    .map((g) => {
      const o = (g ?? {}) as Record<string, unknown>;
      return {
        word: str(o.word, 60),
        pronunciation: str(o.pronunciation, 60),
        partOfSpeech: str(o.partOfSpeech, 30),
        vi: str(o.vi, 160),
        definition: str(o.definition, 240),
      };
    })
    // Only words that really are in the text can be highlighted.
    .filter((g) => g.word && g.vi && text.includes(g.word.toLowerCase()) && !seen.has(g.word.toLowerCase()) && seen.add(g.word.toLowerCase()))
    .slice(0, 8);

  const questions = (Array.isArray(r.questions) ? r.questions : [])
    .map((q) => {
      const o = (q ?? {}) as Record<string, unknown>;
      const options = (Array.isArray(o.options) ? o.options : []).map((x) => str(x, 200)).filter(Boolean).slice(0, 4);
      const answer = typeof o.answer === "number" ? o.answer : Number.parseInt(String(o.answer ?? ""), 10);
      return { question: str(o.question, 300), options, answer, explanation: str(o.explanation, 400) };
    })
    .filter((q) => q.question && q.options.length >= 3 && new Set(q.options.map(key)).size === q.options.length && Number.isInteger(q.answer) && q.answer >= 0 && q.answer < q.options.length)
    .slice(0, 6);
  if (questions.length < 2) return null;
  return { title: str(r.title, 120) || "Reading", paragraphs, glossary, questions };
}

// ── Speaking (answer a question) ─────────────────────────

export function buildSpeakingCheckPrompt(level: CefrLevel, question: string, transcript: string, lang: ExplainLanguage) {
  const explain =
    lang === "vi" ? 'Write `explanation` and every `note` in Vietnamese, speaking to the learner as "bạn".' : 'Write `explanation` and every `note` in simple English, speaking to the learner as "you".';
  return {
    system:
      "You are a friendly, precise English speaking examiner. You get the automatic transcript of a learner's spoken answer. " +
      "Transcripts have no reliable punctuation or capitals and may contain filler words (um, uh): never count those as mistakes. " +
      "Judge grammar, word choice, and whether the answer is relevant and developed enough for the level. Reply with a JSON object only.",
    user: [
      `Learner level: CEFR ${level} (${CEFR_LABELS[level]}).`,
      `Question: ${question}`,
      `Transcript of the spoken answer: ${transcript}`,
      "Return:",
      "- score: 0–10 for this answer at this level (grammar, vocabulary, relevance, how complete it is);",
      "- onTopic: true if the answer responds to the question;",
      "- corrected: the learner's answer with only the real mistakes fixed (keep their words and ideas);",
      "- better: a natural, slightly richer model answer at this level (2–4 sentences);",
      "- mistakes: up to 4 real mistakes as {wrong, right, note};",
      "- explanation: 1–2 sentences of feedback, starting with something they did well, then the one most useful thing to improve.",
      explain,
      'JSON shape: {"score":7,"onTopic":true,"corrected":"…","better":"…","mistakes":[{"wrong":"…","right":"…","note":"…"}],"explanation":"…"}',
    ].join("\n"),
  };
}
