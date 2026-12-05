"use server";

import { z } from "zod";
import { ActionError, runAction } from "@/lib/action";
import { requireUserAction } from "@/lib/dal/context";
import { AiError, groqJson } from "@/lib/ai/groq";
import { takeAiQuota } from "@/lib/ai/quota";
import { CEFR_LEVELS } from "@/features/vocabulary/ai";
import { normalizeGrade } from "@/features/practice/ai";
import { MAX_TURNS, MIN_TURNS_TO_GRADE, SCENARIOS, TURN_MAX_CHARS, buildConversationEvalPrompt, buildConversationReplyPrompt, customScenario, normalizeEvaluation, normalizeReply, type Scenario } from "./conversation";
import { LISTENING_SET_SIZE, SPEAKING_MAX_CHARS, buildListeningSetPrompt, buildReadingPrompt, buildSpeakingCheckPrompt, normalizeListeningSet, normalizeReading } from "./ai";

const level = z.enum(CEFR_LEVELS);
const explainIn = z.enum(["vi", "en"]).default("vi");
const topic = z.string().trim().max(80).optional().nullable();

const SETS_PER_HOUR = 20;
const READINGS_PER_HOUR = 15;
const CHECKS_PER_HOUR = 60;
const CHAT_TURNS_PER_HOUR = 120;
const CHAT_REVIEWS_PER_HOUR = 20;

async function ask(prompt: { system: string; user: string }, opts: { maxTokens: number; temperature: number; reasoning?: "low" | "medium" }) {
  try {
    return await groqJson(
      [
        { role: "system", content: prompt.system },
        { role: "user", content: prompt.user },
      ],
      opts,
    );
  } catch (e) {
    if (e instanceof AiError) throw new ActionError(e.message);
    throw e;
  }
}

const listeningSchema = z.object({ level, topic, avoid: z.array(z.string().max(300)).max(80).optional() });

/** A fresh set of English sentences (with Vietnamese meanings) for dictation at the chosen level. */
export async function generateListeningSetAction(input: z.input<typeof listeningSchema>) {
  return runAction(async () => {
    const user = await requireUserAction();
    const data = listeningSchema.parse(input);
    takeAiQuota("skills-listening", user.id, SETS_PER_HOUR, "listening sets");
    const avoid = (data.avoid ?? []).slice(-60);
    const raw = await ask(buildListeningSetPrompt(data.level, LISTENING_SET_SIZE + 2, data.topic || null, avoid), { maxTokens: 3000, temperature: 0.8 });
    const items = normalizeListeningSet(raw, LISTENING_SET_SIZE, avoid);
    if (items.length < 2) throw new ActionError("The AI returned too few sentences. Please try again.");
    return items;
  });
}

const readingSchema = z.object({ level, topic, explainIn });

/** An original graded reading text with key words and comprehension questions. */
export async function generateReadingAction(input: z.input<typeof readingSchema>) {
  return runAction(async () => {
    const user = await requireUserAction();
    const data = readingSchema.parse(input);
    takeAiQuota("skills-reading", user.id, READINGS_PER_HOUR, "reading texts");
    const raw = await ask(buildReadingPrompt(data.level, data.topic || null, data.explainIn), { maxTokens: 6000, temperature: 0.8, reasoning: "medium" });
    const passage = normalizeReading(raw);
    if (!passage) throw new ActionError("The AI couldn't write a usable text this time. Please try again.");
    return passage;
  });
}

const speakingSchema = z.object({
  level,
  question: z.string().trim().min(3).max(300),
  transcript: z.string().trim().min(2, "Say a little more first").max(SPEAKING_MAX_CHARS),
  explainIn,
});

/** Feedback on a spoken answer (its transcript): score, corrections, a model answer. */
export async function checkSpeakingAction(input: z.input<typeof speakingSchema>) {
  return runAction(async () => {
    const user = await requireUserAction();
    const data = speakingSchema.parse(input);
    takeAiQuota("practice-check", user.id, CHECKS_PER_HOUR, "answer checks");
    const raw = await ask(buildSpeakingCheckPrompt(data.level, data.question, data.transcript, data.explainIn), { maxTokens: 2500, temperature: 0.2 });
    const grade = normalizeGrade(raw, data.transcript, "grammar");
    if (!grade) throw new ActionError("The AI couldn't grade that answer. Please try again.");
    const onTopic = (raw as { onTopic?: unknown }).onTopic !== false;
    // An answer to a different question can't score well, however correct its grammar.
    return { ...grade, score: onTopic ? grade.score : Math.min(grade.score, 3), onTopic };
  });
}

// ── Conversation with an AI partner ─────────────────────

const conversationBase = {
  level,
  scenarioId: z.string().max(40),
  customTopic: z.string().trim().max(80).optional().nullable(),
  history: z
    .array(z.object({ role: z.enum(["ai", "user"]), text: z.string().trim().min(1).max(TURN_MAX_CHARS), wpm: z.number().min(0).max(400).optional().nullable() }))
    .max(MAX_TURNS * 2 + 2),
};

function scenarioFor(id: string, custom: string | null | undefined): Scenario {
  if (id === "custom" && custom?.trim()) return customScenario(custom);
  const s = SCENARIOS.find((x) => x.id === id);
  if (!s) throw new ActionError("Choose a topic first.");
  return s;
}

const replySchema = z.object({ ...conversationBase, explainIn });

/** The AI partner's next line (or its opening line when the history is empty), with a coaching check of the learner's last line. */
export async function conversationReplyAction(input: z.input<typeof replySchema>) {
  return runAction(async () => {
    const user = await requireUserAction();
    const data = replySchema.parse(input);
    const scenario = scenarioFor(data.scenarioId, data.customTopic);
    const turnsLeft = MAX_TURNS - data.history.filter((t) => t.role === "user").length;
    if (turnsLeft < 0) throw new ActionError("This conversation is finished. Get your feedback or start a new one.");
    takeAiQuota("skills-chat", user.id, CHAT_TURNS_PER_HOUR, "conversation turns");
    const raw = await ask(buildConversationReplyPrompt(data.level, scenario, data.history, turnsLeft, data.explainIn), { maxTokens: 1200, temperature: 0.7 });
    const out = normalizeReply(raw);
    if (!out.reply) throw new ActionError("The AI didn't answer. Please try again.");
    return out;
  });
}

const evaluationSchema = z.object({ ...conversationBase, explainIn });

/** Feedback on the whole conversation: overall and part scores, strengths, corrections and phrases to learn. */
export async function evaluateConversationAction(input: z.input<typeof evaluationSchema>) {
  return runAction(async () => {
    const user = await requireUserAction();
    const data = evaluationSchema.parse(input);
    if (data.history.filter((t) => t.role === "user").length < MIN_TURNS_TO_GRADE) throw new ActionError(`Speak at least ${MIN_TURNS_TO_GRADE} times before getting feedback.`);
    const scenario = scenarioFor(data.scenarioId, data.customTopic);
    takeAiQuota("skills-chat-review", user.id, CHAT_REVIEWS_PER_HOUR, "conversation reviews");
    const raw = await ask(buildConversationEvalPrompt(data.level, scenario, data.history, data.explainIn), { maxTokens: 4000, temperature: 0.2, reasoning: "medium" });
    const evaluation = normalizeEvaluation(raw);
    if (!evaluation) throw new ActionError("The AI couldn't review this conversation. Please try again.");
    return evaluation;
  });
}
