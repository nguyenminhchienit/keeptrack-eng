import { describe, expect, it } from "vitest";
import { normalizeListeningSet, normalizeReading } from "./ai";

describe("normalizeListeningSet", () => {
  it("keeps clean sentences, drops repeats, odd ones and those to avoid", () => {
    const raw = {
      items: [
        { en: "I usually walk to work in the morning.", vi: "Tôi thường đi bộ đi làm vào buổi sáng." },
        { en: "I usually walk to work in the morning!", vi: "trùng" },
        { en: "Too short", vi: "ngắn" },
        { en: "She said (quietly) that she was tired.", vi: "ngoặc" },
        { en: "We met at the café yesterday.", vi: "" },
        { en: "Old sentence to avoid here.", vi: "cũ" },
        { en: "The train leaves at half past six.", vi: "Tàu rời đi lúc sáu rưỡi." },
      ],
    };
    const out = normalizeListeningSet(raw, 5, ["old sentence to avoid here"]);
    expect(out.map((s) => s.en)).toEqual(["I usually walk to work in the morning.", "The train leaves at half past six."]);
  });

  it("returns nothing for unusable output", () => {
    expect(normalizeListeningSet(null, 5)).toEqual([]);
    expect(normalizeListeningSet({ items: "nope" }, 5)).toEqual([]);
  });
});

describe("normalizeReading", () => {
  const paragraph = "Every morning Lan rides her old bicycle along the river to the small bakery where she works. ".repeat(3);
  const base = {
    title: "Lan's bakery",
    paragraphs: [paragraph, "In the afternoon she reads books in a quiet corner of the park near her flat."],
    glossary: [
      { word: "bakery", pronunciation: "/ˈbeɪkəri/", partOfSpeech: "noun", vi: "tiệm bánh", definition: "a shop that sells bread" },
      { word: "spaceship", pronunciation: "", partOfSpeech: "noun", vi: "tàu vũ trụ", definition: "not in the text" },
      { word: "Bakery", pronunciation: "", partOfSpeech: "noun", vi: "trùng", definition: "duplicate" },
    ],
    questions: [
      { question: "How does Lan get to work?", options: ["By bus", "By bicycle", "On foot", "By car"], answer: 1, explanation: "Cô ấy đi xe đạp." },
      { question: "Where does she read?", options: ["At work", "In a park", "At home", "On a train"], answer: "1", explanation: "" },
      { question: "Broken answer", options: ["a", "b", "c", "d"], answer: 7, explanation: "" },
      { question: "Duplicate options", options: ["same", "same", "x", "y"], answer: 0, explanation: "" },
    ],
  };

  it("keeps glossary words that are in the text and valid questions", () => {
    const r = normalizeReading(base)!;
    expect(r.title).toBe("Lan's bakery");
    expect(r.paragraphs).toHaveLength(2);
    expect(r.glossary.map((g) => g.word)).toEqual(["bakery"]);
    expect(r.questions.map((q) => q.answer)).toEqual([1, 1]);
  });

  it("rejects a passage that is too short or has too few questions", () => {
    expect(normalizeReading({ ...base, paragraphs: ["Too short."] })).toBeNull();
    expect(normalizeReading({ ...base, questions: base.questions.slice(0, 1) })).toBeNull();
    expect(normalizeReading("nope")).toBeNull();
  });
});
