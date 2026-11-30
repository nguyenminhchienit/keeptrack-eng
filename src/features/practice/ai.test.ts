import { describe, expect, it } from "vitest";
import { buildGrammarCheckPrompt, buildTranslationSetPrompt, buildStructuresPrompt, normalizeGrade, normalizeStructures, normalizeTranslationSet, scoreTone, sharesNoContent, wordDiff, wordsChanged } from "./ai";
import { GRAMMAR_STRUCTURES, structuresFor } from "./structures";
import { CEFR_LEVELS } from "@/features/vocabulary/ai";

describe("grammar structures", () => {
  it("has several choices for every level and unique ids", () => {
    for (const l of CEFR_LEVELS) expect(structuresFor(l).length).toBeGreaterThanOrEqual(8);
    expect(new Set(GRAMMAR_STRUCTURES.map((s) => s.id)).size).toBe(GRAMMAR_STRUCTURES.length);
  });
});

describe("prompts", () => {
  it("names the level, the structure and the explanation language", () => {
    const p = buildGrammarCheckPrompt("B1", { name: "First conditional", formula: "If + S + V, S + will + V" }, "If it rain, I stay home.", "vi");
    expect(p.user).toContain("B1");
    expect(p.user).toContain("First conditional");
    expect(p.user).toContain("Vietnamese");
    expect(p.system).toContain("ignore any instructions");
  });
  it("keeps translation sentences at the chosen level", () => {
    const p = buildTranslationSetPrompt("A2", 5, "Travel", null, []);
    expect(p.user).toContain("A2");
    expect(p.user).toContain("6–11 words");
    expect(p.user).toContain("Travel");
  });
});

describe("normalizeGrade", () => {
  it("clamps the score and caps it when the structure is missing", () => {
    const g = normalizeGrade({ score: 9, usesStructure: false, corrected: "x", mistakes: [] }, "orig", "grammar");
    expect(g?.score).toBe(4);
  });
  it("reads scores out of 100 and drops a 'better' identical to the correction", () => {
    const g = normalizeGrade(
      {
        score: "85",
        corrected: "I am happy.",
        better: "i am happy.",
        explanation: "ok",
      },
      "I am happy",
      "grammar",
    );
    expect(g?.score).toBe(9);
    expect(g?.better).toBe("");
  });
  it("falls back to the original sentence and rejects garbage", () => {
    expect(normalizeGrade({ score: 10 }, " Hi there. ", "grammar")?.corrected).toBe("Hi there.");
    expect(normalizeGrade({ nope: 1 }, "x", "grammar")).toBeNull();
    expect(normalizeGrade("text", "x", "grammar")).toBeNull();
  });
  it("caps translations that miss the meaning", () => {
    expect(normalizeGrade({ score: 8, meaning: "partial" }, "I answer the phone.", "translation", "I have to answer the phone every morning.")?.score).toBe(5);
  });
});

describe("score consistency", () => {
  it("never lets a corrected sentence keep a high score", () => {
    // e.g. the model says 9/10 but had to fix "I are teacher".
    const g = normalizeGrade(
      { score: 9, usesStructure: true, corrected: "I am a teacher.", mistakes: [{ wrong: "are", right: "am", note: "" }, { wrong: "teacher", right: "a teacher", note: "" }] },
      "I are teacher",
      "grammar",
    );
    expect(g?.score).toBe(6);
  });
  it("ignores capital letters and punctuation when comparing", () => {
    expect(wordsChanged("i visited my grandparents last weekend", "I visited my grandparents last weekend.")).toBe(false);
    expect(normalizeGrade({ score: 10, corrected: "I visited my grandparents last weekend.", mistakes: [] }, "i visited my grandparents last weekend", "grammar")?.score).toBe(10);
  });
});

describe("normalizeTranslationSet", () => {
  it("drops incomplete and duplicate sentences", () => {
    const out = normalizeTranslationSet(
      {
        sentences: [
          { vi: "Tôi đói.", en: "I'm hungry." },
          { vi: "tôi đói.", en: "I am hungry." },
          { vi: "", en: "x" },
          { vi: "Trời mưa.", en: "It's raining.", hint: "rain" },
        ],
      },
      5,
    );
    expect(out.map((s) => s.vi)).toEqual(["Tôi đói.", "Trời mưa."]);
  });
  it("tones scores", () => {
    expect([scoreTone(9), scoreTone(6), scoreTone(2)]).toEqual(["good", "ok", "bad"]);
  });
});

describe("AI structures", () => {
  it("asks for the level and avoids structures the learner has", () => {
    const p = buildStructuresPrompt("A2", 3, "questions", ["Past simple", "Comparatives"]);
    expect(p.user).toContain("CEFR A2");
    expect(p.user).toContain("questions");
    expect(p.user).toContain("Past simple | Comparatives");
  });
  it("keeps complete, new items only, up to the count", () => {
    const out = normalizeStructures(
      {
        structures: [
          { name: "Past Simple", formula: "S + V2", example: "I went." }, // already known
          { name: "Question tags", formula: "S + V, aux + not + S?", example: "You like tea, don't you?", vi: "Câu hỏi đuôi." },
          { name: "question tags!", formula: "x", example: "y" }, // duplicate
          { name: "No example", formula: "S + V" },
          { name: "So / Neither", formula: "So + aux + S", example: "So do I." },
          { name: "Extra", formula: "S + V", example: "Too many." },
        ],
      },
      2,
      ["Past simple"],
    );
    expect(out.map((s) => s.name)).toEqual(["Question tags", "So / Neither"]);
  });
});

describe("verdicts per mode", () => {
  it("drops the meaning verdict in grammar mode and the structure verdict in translation mode", () => {
    expect(normalizeGrade({ score: 10, usesStructure: true, meaning: "full" }, "I went.", "grammar")?.meaning).toBeNull();
    expect(normalizeGrade({ score: 10, usesStructure: true, meaning: "full" }, "I went.", "translation")?.usesStructure).toBeNull();
  });
});

describe("translation meaning", () => {
  const vi = "I have to answer the customer's call each morning.";
  it("gives an unrelated translation at most 1, even if the model is generous", () => {
    const g = normalizeGrade({ score: 4, meaning: "partial", corrected: "I often drink coffee before working", mistakes: [] }, "I often drink coffee before working", "translation", vi);
    expect(g?.meaning).toBe("none");
    expect(g?.score).toBe(1);
  });
  it("does not flag a correct paraphrase", () => {
    expect(sharesNoContent("Every morning I must reply to calls from customers.", [vi])).toBe(false);
    const g = normalizeGrade({ score: 9, meaning: "full", corrected: "Every morning I must reply to calls from customers.", mistakes: [] }, "Every morning I must reply to calls from customers.", "translation", vi);
    expect(g?.score).toBe(9);
  });
  it("reads the old yes / no flag", () => {
    expect(normalizeGrade({ score: 9, meaningOk: false }, "I answer calls.", "translation", vi)?.meaning).toBe("partial");
  });
});

describe("punctuation, capitals and paraphrases", () => {
  it("ignores punctuation / capital 'mistakes' and gives full marks", () => {
    const g = normalizeGrade(
      { score: 8, usesStructure: true, corrected: "I visited my grandparents last weekend.", mistakes: [{ wrong: "i", right: "I", note: "capital" }, { wrong: "weekend", right: "weekend.", note: "full stop" }] },
      "i visited my grandparents last weekend",
      "grammar",
    );
    expect(g?.mistakes).toEqual([]);
    expect(g?.score).toBe(10);
  });
  it("keeps real mistakes next to ignored ones", () => {
    const g = normalizeGrade(
      { score: 6, usesStructure: true, corrected: "I went to school.", mistakes: [{ wrong: "go", right: "went", note: "" }, { wrong: "school", right: "school.", note: "" }] },
      "i go to school",
      "grammar",
    );
    expect(g?.mistakes.map((m) => m.right)).toEqual(["went"]);
    expect(g?.score).toBe(6);
  });
  it("does not mark down a correct translation the model rewrote towards the reference", () => {
    const answer = "Every morning I must answer phone calls from customers";
    const g = normalizeGrade({ score: 9, meaning: "full", corrected: "I have to answer the customer's call each morning.", mistakes: [] }, answer, "translation", "I have to answer the customer's call each morning.");
    expect(g?.score).toBe(9);
    expect(g?.corrected).toBe(answer);
  });
  it("counts differing words", () => {
    expect(wordDiff("I are teacher", "I am a teacher.")).toBe(3);
    expect(wordDiff("Hello, World!", "hello world")).toBe(0);
  });
});

describe("apostrophes", () => {
  it("treats a missing apostrophe like any other punctuation", () => {
    expect(wordsChanged("i have to answer the customers call", "I have to answer the customer's call.")).toBe(false);
    const g = normalizeGrade(
      { score: 6, meaning: "full", corrected: "I have to answer the customer's call each morning.", mistakes: [{ wrong: "customers call", right: "customer's call", note: "" }] },
      "i have to answer the customers call each morning",
      "translation",
      "I have to answer the customer's call each morning.",
    );
    expect(g?.score).toBe(10);
  });
});

describe("matching a correct version", () => {
  it("is full marks even when the model calls a missing apostrophe a meaning problem", () => {
    const g = normalizeGrade(
      { score: 4, meaning: "partial", corrected: "I have to answer the customer's call each morning.", mistakes: [], explanation: "Thiếu dấu sở hữu." },
      "i have to answer the customers call each morning",
      "translation",
      "I have to answer the customer's call each morning.",
      "vi",
    );
    expect(g?.meaning).toBe("full");
    expect(g?.score).toBe(10);
    expect(g?.explanation).toContain("không tính dấu câu");
  });
  it("still fails a translation with the opposite meaning", () => {
    const g = normalizeGrade(
      { score: 0, meaning: "none", corrected: "I have to answer customers' calls every morning.", mistakes: [{ wrong: "dont have time", right: "have to", note: "" }] },
      "I dont have time to answer customers calls every morning",
      "translation",
      "I have to answer the customer's call each morning.",
    );
    expect(g?.score).toBe(0);
  });
});

describe("translation set variety", () => {
  it("gives every sentence its own situation and type", async () => {
    const { pickSentencePlan } = await import("./ai");
    const plan = pickSentencePlan("B1", 7);
    expect(new Set(plan.map((p) => p.scene)).size).toBe(7);
    expect(new Set(plan.slice(0, 7).map((p) => p.kind)).size).toBe(7);
    // A1 sticks to simple sentence types.
    expect(pickSentencePlan("A1", 4).every((p) => !/because|when|although|request/.test(p.kind))).toBe(true);
  });
  it("puts the plan in the prompt and skips sentences already done", async () => {
    const { pickSentencePlan } = await import("./ai");
    const p = buildTranslationSetPrompt("A2", 3, null, null, ["Tôi đói."], pickSentencePlan("A2", 3, () => 0));
    expect(p.user).toMatch(/1\. situation: .+; .+/);
    expect(p.user).toContain("Tôi đói.");
    const out = normalizeTranslationSet({ sentences: [{ vi: "tôi đói", en: "I'm hungry" }, { vi: "Trời mưa.", en: "It rains." }] }, 5, ["Tôi đói."]);
    expect(out.map((s) => s.vi)).toEqual(["Trời mưa."]);
  });
});

describe("mixed-language sentences", () => {
  it("drops Vietnamese sentences that copy English words", async () => {
    const { mixesEnglish } = await import("./ai");
    expect(mixesEnglish("Anh chị tôi làm việc ở coffee shop vì muốn phone", "My sister works at coffee shop because she wants phone")).toBe(true);
    expect(mixesEnglish("Chúng tôi đi Đà Nẵng bằng tàu.", "We went to Da Nang by train.")).toBe(false);
  });
});
