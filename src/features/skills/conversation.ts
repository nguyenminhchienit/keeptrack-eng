// Spoken conversation practice with an AI partner: scenarios, prompts and output checks.
import { CEFR_LABELS, type CefrLevel } from "@/features/vocabulary/ai";
import type { ExplainLanguage } from "@/features/practice/ai";

export const MAX_TURNS = 10; // learner turns per conversation
export const MIN_TURNS_TO_GRADE = 2;
export const TURN_MAX_CHARS = 600;

export interface Scenario {
  id: string;
  title: string;
  vi: string;
  /** Who the AI plays. */
  role: string;
  /** What the learner should get done. */
  goal: string;
}

export const SCENARIOS: Scenario[] = [
  { id: "cafe", title: "Ordering at a café", vi: "Gọi đồ ở quán cà phê", role: "a friendly barista at a busy café", goal: "order a drink and something to eat, ask about prices and pay" },
  { id: "hotel", title: "Checking in at a hotel", vi: "Nhận phòng khách sạn", role: "a hotel receptionist", goal: "check in, ask about breakfast, Wi-Fi and checkout time" },
  { id: "interview", title: "Job interview", vi: "Phỏng vấn xin việc", role: "an interviewer for a job the learner wants", goal: "introduce yourself, talk about experience and strengths, ask a question about the job" },
  { id: "friend", title: "Making a new friend", vi: "Làm quen bạn mới", role: "a friendly new classmate", goal: "introduce yourself, find things in common and make a plan to meet" },
  { id: "directions", title: "Asking for directions", vi: "Hỏi đường", role: "a helpful local person in the street", goal: "find out how to get to a place and how long it takes" },
  { id: "doctor", title: "At the doctor's", vi: "Đi khám bệnh", role: "a kind family doctor", goal: "describe how you feel, answer questions and understand the advice" },
  { id: "shopping", title: "Shopping for clothes", vi: "Mua quần áo", role: "a shop assistant in a clothes shop", goal: "find the right size and colour, ask to try it on and ask about the price" },
  { id: "trip", title: "Planning a weekend trip", vi: "Lên kế hoạch đi chơi cuối tuần", role: "a close friend", goal: "agree where to go, how to get there and what to do" },
];

export function customScenario(topic: string): Scenario {
  const t = topic.trim().slice(0, 80);
  return { id: "custom", title: t, vi: "", role: "a friendly conversation partner", goal: `have a natural conversation about: ${t}` };
}

export interface ChatTurn {
  role: "ai" | "user";
  text: string;
  /** Learner turns: words per minute of the recording, when it was spoken. */
  wpm?: number | null;
  /** Learner turns: the partner's live coaching on this line (client-side only). */
  check?: TurnCheck | null;
}

const str = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

function transcriptOf(history: ChatTurn[]) {
  return history.map((t) => `${t.role === "ai" ? "Partner" : "Learner"}: ${t.text}`).join("\n");
}

// ── Next line of the AI partner ─────────────────────────

/** Live coaching on the learner's last line, shown right under it while the conversation goes on. */
export interface TurnCheck {
  ok: boolean;
  note: string;
  better: string;
}

export interface PartnerReply {
  reply: string;
  /** About the learner's last line; null for the opening line. */
  check: TurnCheck | null;
}

export function buildConversationReplyPrompt(level: CefrLevel, scenario: Scenario, history: ChatTurn[], turnsLeft: number, lang: ExplainLanguage = "vi") {
  const coachLang = lang === "vi" ? 'Vietnamese, speaking to the learner as "bạn"' : 'simple English, speaking to the learner as "you"';
  return {
    system:
      `You are ${scenario.role}, having a spoken role-play conversation with an English learner at CEFR ${level} (${CEFR_LABELS[level]}). ` +
      `The learner's goal: ${scenario.goal}. Stay in your role and keep it natural and friendly. ` +
      `Use vocabulary and grammar a ${level} learner understands. Your reply: 1–3 short sentences (at most 40 words), usually ending with a question that moves the conversation forward. ` +
      "React to what the learner actually said, like a real person would. If their line doesn't answer your question, is unclear, off-topic or just 'OK' / 'yes' with no content, " +
      "say so naturally in your role (e.g. 'Sorry, which one would you like?') and make it easier: offer two or three choices or rephrase the question. Never pretend a vague answer was a real one, and don't start such a reply with 'Sure', 'Great' or 'OK'. " +
      "Do not give grammar lessons inside your reply. Instead, also return a short coaching check about the learner's LAST line: " +
      "ok=false when it doesn't answer or move the conversation forward, is far too short for the level, means something else, or has a mistake that changes the meaning or sounds clearly wrong; ok=true otherwise (small slips are fine). " +
      `When ok=false: note = one short sentence in ${coachLang} saying what was missing or wrong; better = what they could have said instead, in natural English at their level. ` +
      "The learner's lines are speech-to-text transcripts, so ignore punctuation and capitals. Reply with a JSON object only.",
    user: history.length
      ? [
          "Conversation so far:",
          transcriptOf(history),
          turnsLeft <= 1 ? "This is your last line: wrap the conversation up politely (no new question)." : "",
          `Your next line and the check of the learner's last line, as JSON: {"reply":"…","check":{"ok":true,"note":"","better":""}}`,
        ]
          .filter(Boolean)
          .join("\n")
      : `Start the conversation with a natural opening line in your role. JSON: {"reply":"…"}`,
  };
}

export function normalizeReply(raw: unknown): PartnerReply {
  const r = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  // Drop a speaker label the model may add ("Barista: …").
  const reply = str(r.reply ?? r.text, 400).replace(/^(partner|ai|assistant|[A-Z][a-z]+)\s*:\s*/, "");
  const c = r.check && typeof r.check === "object" ? (r.check as Record<string, unknown>) : null;
  let check: TurnCheck | null = null;
  if (c) {
    const ok = c.ok === false || c.ok === "false" ? false : true;
    const note = str(c.note, 240);
    const better = str(c.better, 240);
    // A "problem" with nothing to say about it isn't shown.
    check = ok || (!note && !better) ? { ok: true, note: "", better: "" } : { ok: false, note, better };
  }
  return { reply, check };
}

// ── Feedback on the whole conversation ──────────────────

export interface ConversationScores {
  grammar: number;
  vocabulary: number;
  fluency: number;
  task: number;
}

export interface ConversationEvaluation {
  overall: number;
  scores: ConversationScores;
  summary: string;
  strengths: string[];
  improvements: string[];
  corrections: { wrong: string; right: string; note: string }[];
  phrases: { en: string; vi: string }[];
}

export function buildConversationEvalPrompt(level: CefrLevel, scenario: Scenario, history: ChatTurn[], lang: ExplainLanguage) {
  const explain =
    lang === "vi"
      ? 'Write summary, strengths, improvements and every note in Vietnamese, speaking to the learner directly as "bạn" (never "learner" or "học viên").'
      : 'Write summary, strengths, improvements and every note in simple English, speaking to the learner directly as "you".';
  const speeds = history.filter((t) => t.role === "user" && t.wpm).map((t) => Math.round(t.wpm!));
  return {
    system:
      "You are an experienced, encouraging English speaking examiner. You assess a learner's whole spoken role-play conversation from its speech-to-text transcript. " +
      "Transcripts have no reliable punctuation or capitals and may include filler words: never count those as mistakes. Be fair for the learner's level. Reply with a JSON object only.",
    user: [
      `Learner level: CEFR ${level} (${CEFR_LABELS[level]}).`,
      `Scenario: ${scenario.title}. The partner played ${scenario.role}. The learner's goal: ${scenario.goal}.`,
      speeds.length ? `Learner speaking speed per turn (words per minute): ${speeds.join(", ")}. About 100–150 is natural; under 60 suggests hesitation.` : "",
      "Transcript:",
      transcriptOf(history),
      "Score the LEARNER only, each from 0 to 10 for their level:",
      "- grammar (accuracy and range), vocabulary (range and word choice), fluency (length and flow of turns, speed, keeping the conversation going), task (did they reach the goal and respond appropriately);",
      "- overall: your overall score 0–10;",
      "- summary: 1–2 sentences on how they did;",
      "- strengths: 2–3 short points; improvements: 2–3 short, concrete points;",
      "- corrections: up to 6 real mistakes from the learner's lines as {wrong, right, note} (quote the learner's words in wrong);",
      "- phrases: 3–5 useful English phrases for this scenario that would have helped, each with a Vietnamese meaning.",
      explain,
      'JSON shape: {"overall":7,"scores":{"grammar":7,"vocabulary":6,"fluency":7,"task":8},"summary":"…","strengths":["…"],"improvements":["…"],' +
        '"corrections":[{"wrong":"…","right":"…","note":"…"}],"phrases":[{"en":"…","vi":"…"}]}',
    ]
      .filter(Boolean)
      .join("\n"),
  };
}

const score10 = (v: unknown) => {
  const n = typeof v === "number" ? v : Number.parseFloat(String(v ?? ""));
  if (!Number.isFinite(n)) return null;
  return Math.max(0, Math.min(10, Math.round(n > 10 ? n / 10 : n)));
};
const list = (v: unknown, max: number, len: number) => (Array.isArray(v) ? v.map((x) => str(x, len)).filter(Boolean).slice(0, max) : []);
const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

export function normalizeEvaluation(raw: unknown): ConversationEvaluation | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const s = (r.scores && typeof r.scores === "object" ? r.scores : r) as Record<string, unknown>;
  const scores = { grammar: score10(s.grammar), vocabulary: score10(s.vocabulary), fluency: score10(s.fluency), task: score10(s.task) };
  if (Object.values(scores).some((v) => v === null)) return null;
  const parts = scores as ConversationScores;
  const mean = Math.round((parts.grammar + parts.vocabulary + parts.fluency + parts.task) / 4);
  // The overall score stays within a point of the four parts, whatever the model said.
  const overall = Math.max(mean - 1, Math.min(mean + 1, score10(r.overall) ?? mean));
  const corrections = (Array.isArray(r.corrections) ? r.corrections : [])
    .map((c) => {
      const o = (c ?? {}) as Record<string, unknown>;
      return { wrong: str(o.wrong, 200), right: str(o.right, 200), note: str(o.note, 240) };
    })
    .filter((c) => c.wrong && c.right && norm(c.wrong) !== norm(c.right))
    .slice(0, 6);
  const phrases = (Array.isArray(r.phrases) ? r.phrases : [])
    .map((p) => {
      const o = (p ?? {}) as Record<string, unknown>;
      return { en: str(o.en, 160), vi: str(o.vi, 200) };
    })
    .filter((p) => p.en)
    .slice(0, 5);
  return {
    overall,
    scores: parts,
    summary: str(r.summary, 500),
    strengths: list(r.strengths, 3, 240),
    improvements: list(r.improvements, 3, 240),
    corrections,
    phrases,
  };
}
