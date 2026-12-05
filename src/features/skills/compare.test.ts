import { describe, expect, it } from "vitest";
import { compareWords, keysOf } from "./compare";

describe("keysOf", () => {
  it("ignores capitals and punctuation, expands contractions and small numbers", () => {
    expect(keysOf("Hello,")).toEqual(["hello"]);
    expect(keysOf("I'm")).toEqual(["i", "am"]);
    expect(keysOf("Don’t")).toEqual(["do", "not"]);
    expect(keysOf("10")).toEqual(["ten"]);
    expect(keysOf("21")).toEqual(["twenty", "one"]);
    expect(keysOf("2015")).toEqual(["2015"]);
    expect(keysOf("well-known")).toEqual(["well", "known"]);
    expect(keysOf("—")).toEqual([]);
  });
});

describe("compareWords", () => {
  it("scores a perfect attempt 100% whatever the punctuation and contractions", () => {
    const r = compareWords("I'm going to the airport at 10 o'clock.", "i am going to the airport at ten oclock");
    expect(r.accuracy).toBe(100);
    expect(r.tokens.every((t) => t.status === "ok")).toBe(true);
    expect(r.extra).toEqual([]);
  });

  it("marks missing and wrong words, and lists extra ones", () => {
    const r = compareWords("She usually walks to school.", "She walk to the school");
    expect(r.tokens.map((t) => t.status)).toEqual(["ok", "miss", "miss", "ok", "ok"]);
    expect(r.extra).toEqual(["walk", "the"]);
    expect(r.correct).toBe(3);
    expect(r.total).toBe(5);
    expect(r.accuracy).toBe(40); // (3 − 2×0.5) / 5
  });

  it("needs every part of a contraction", () => {
    const r = compareWords("We're late", "we late");
    expect(r.tokens[0]!.status).toBe("miss");
  });

  it("accepts near spellings only in fuzzy mode", () => {
    expect(compareWords("My favourite colour", "my favorite color", { fuzzy: true }).accuracy).toBe(100);
    expect(compareWords("My favourite colour", "my favorite color").accuracy).toBeLessThan(100);
    // short words must match exactly even in fuzzy mode
    expect(compareWords("I eat", "I ate", { fuzzy: true }).tokens[1]!.status).toBe("miss");
  });

  it("never goes below 0 or above 100", () => {
    expect(compareWords("Hi", "a b c d e f").accuracy).toBe(0);
    expect(compareWords("", "anything").accuracy).toBe(0);
  });
});
