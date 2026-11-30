import { describe, expect, it } from "vitest";
import { buildVocabularyPrompt, difficultyFor, normalizeGeneratedWords, toCefr } from "./ai";

describe("AI vocabulary helpers", () => {
  it("maps level codes to CEFR bands", () => {
    expect(toCefr("A2")).toBe("A2");
    expect(toCefr("b1+")).toBe("B1");
    expect(toCefr("Starter")).toBe("B1");
    expect(difficultyFor("A1")).toBe("EASY");
    expect(difficultyFor("B2")).toBe("MEDIUM");
    expect(difficultyFor("C1")).toBe("HARD");
  });

  it("asks for the exact count and lists words to avoid", () => {
    const { user } = buildVocabularyPrompt("Travel", "A2", 12, ["luggage"]);
    expect(user).toContain("exactly 12");
    expect(user).toContain('"Travel"');
    expect(user).toContain("CEFR level A2");
    expect(user).toContain("luggage");
  });

  it("cleans, de-duplicates and caps the model output", () => {
    const raw = {
      words: [
        { word: " Luggage ", pronunciation: "ˈlʌɡ.ɪdʒ", partOfSpeech: "Noun.", vietnameseMeaning: "hành lý", definition: "bags", example: "My luggage is heavy." },
        { word: "luggage", vietnameseMeaning: "dup" },
        { word: "passport", meaning: "hộ chiếu" },
        { word: "visa" },
        { word: "" },
        "not an object",
        { word: "delay" },
      ],
    };
    const out = normalizeGeneratedWords(raw, 3, ["Visa"]);
    expect(out.map((w) => w.word)).toEqual(["Luggage", "passport", "delay"]);
    expect(out[0]).toMatchObject({ pronunciation: "/ˈlʌɡ.ɪdʒ/", partOfSpeech: "noun", vietnameseMeaning: "hành lý" });
    expect(out[1]!.vietnameseMeaning).toBe("hộ chiếu");
  });

  it("tolerates a bare array or garbage", () => {
    expect(normalizeGeneratedWords([{ word: "rice" }], 10)).toHaveLength(1);
    expect(normalizeGeneratedWords(null, 10)).toEqual([]);
    expect(normalizeGeneratedWords({ words: "nope" }, 10)).toEqual([]);
  });
});
