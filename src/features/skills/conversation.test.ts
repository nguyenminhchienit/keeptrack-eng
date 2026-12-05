import { describe, expect, it } from "vitest";
import { SCENARIOS, buildConversationEvalPrompt, buildConversationReplyPrompt, normalizeEvaluation, normalizeReply } from "./conversation";

const cafe = SCENARIOS[0]!;

describe("normalizeReply", () => {
  it("returns the line without a speaker label", () => {
    expect(normalizeReply({ reply: "Barista: Hi there! What can I get you?" }).reply).toBe("Hi there! What can I get you?");
    expect(normalizeReply({ reply: "  Hello!   How are you? " }).reply).toBe("Hello! How are you?");
    expect(normalizeReply(null)).toEqual({ reply: "", check: null });
  });

  it("keeps a coaching check only when there is something to say", () => {
    const bad = normalizeReply({ reply: "Sorry, which drink?", check: { ok: false, note: "Bạn chưa nói muốn uống gì.", better: "I'd like a latte, please." } });
    expect(bad.check).toEqual({ ok: false, note: "Bạn chưa nói muốn uống gì.", better: "I'd like a latte, please." });
    expect(normalizeReply({ reply: "Great!", check: { ok: "false", note: "", better: "" } }).check).toEqual({ ok: true, note: "", better: "" });
    expect(normalizeReply({ reply: "Great!", check: { ok: true, note: "x" } }).check?.ok).toBe(true);
    expect(normalizeReply({ reply: "Hi!" }).check).toBeNull();
  });
});

describe("prompts", () => {
  it("opens without history and wraps up on the last turn", () => {
    expect(buildConversationReplyPrompt("A2", cafe, [], 10).user).toContain("Start the conversation");
    const last = buildConversationReplyPrompt("A2", cafe, [{ role: "ai", text: "Hi!" }, { role: "user", text: "a coffee please" }], 1).user;
    expect(last).toContain("Learner: a coffee please");
    expect(last).toContain("last line");
    expect(buildConversationReplyPrompt("A2", cafe, [{ role: "user", text: "ok" }], 5, "vi").system).toContain("Vietnamese");
  });

  it("gives the evaluator the learner's speaking speed", () => {
    const p = buildConversationEvalPrompt("B1", cafe, [{ role: "ai", text: "Hi" }, { role: "user", text: "hello", wpm: 92.4 }], "vi");
    expect(p.user).toContain("words per minute): 92");
    expect(p.user).toContain("Vietnamese");
  });
});

describe("normalizeEvaluation", () => {
  const raw = {
    overall: 9,
    scores: { grammar: 6, vocabulary: "7", fluency: 60, task: 8 },
    summary: "Bạn giao tiếp khá tốt.",
    strengths: ["Trả lời đúng ý", "", "Lịch sự"],
    improvements: ["Dùng thì quá khứ"],
    corrections: [
      { wrong: "I want a coffee hot", right: "I'd like a hot coffee", note: "Tính từ đứng trước danh từ" },
      { wrong: "Thank you.", right: "thank you", note: "chỉ khác dấu câu" },
      { wrong: "", right: "x", note: "" },
    ],
    phrases: [{ en: "Could I have…?", vi: "Cho tôi…" }, { en: "", vi: "trống" }],
  };

  it("clamps scores, keeps the overall near the parts and drops empty or punctuation-only items", () => {
    const e = normalizeEvaluation(raw)!;
    expect(e.scores).toEqual({ grammar: 6, vocabulary: 7, fluency: 6, task: 8 });
    expect(e.overall).toBe(8); // mean 7 → at most 8, not the model's 9
    expect(e.strengths).toEqual(["Trả lời đúng ý", "Lịch sự"]);
    expect(e.corrections).toHaveLength(1);
    expect(e.phrases).toEqual([{ en: "Could I have…?", vi: "Cho tôi…" }]);
  });

  it("rejects output without the four scores", () => {
    expect(normalizeEvaluation({ overall: 7, scores: { grammar: 7 } })).toBeNull();
    expect(normalizeEvaluation("nope")).toBeNull();
  });
});
