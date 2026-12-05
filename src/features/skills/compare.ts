// Word-by-word comparison of what the learner typed (dictation) or said (read aloud) with the target
// sentence. Capitals, punctuation, contractions and small numbers don't count as differences.

const CONTRACTIONS: Record<string, string> = {
  "i'm": "i am", "you're": "you are", "we're": "we are", "they're": "they are", "he's": "he is", "she's": "she is",
  "it's": "it is", "that's": "that is", "there's": "there is", "here's": "here is", "what's": "what is", "where's": "where is",
  "who's": "who is", "how's": "how is", "isn't": "is not", "aren't": "are not", "wasn't": "was not", "weren't": "were not",
  "don't": "do not", "doesn't": "does not", "didn't": "did not", "can't": "can not", "cannot": "can not", "couldn't": "could not",
  "won't": "will not", "wouldn't": "would not", "shouldn't": "should not", "mustn't": "must not", "haven't": "have not",
  "hasn't": "has not", "hadn't": "had not", "i've": "i have", "you've": "you have", "we've": "we have", "they've": "they have",
  "i'll": "i will", "you'll": "you will", "we'll": "we will", "they'll": "they will", "he'll": "he will", "she'll": "she will",
  "it'll": "it will", "i'd": "i would", "you'd": "you would", "we'd": "we would", "they'd": "they would", "he'd": "he would",
  "she'd": "she would", "let's": "let us", "gonna": "going to", "wanna": "want to", "ok": "okay",
};

const ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen",
  "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];

/** 0–100 as words ("21" → "twenty one"); other numbers stay as digits. */
function numberWords(n: number): string | null {
  if (!Number.isInteger(n) || n < 0 || n > 100) return null;
  if (n === 100) return "one hundred";
  if (n < 20) return ONES[n]!;
  return n % 10 ? `${TENS[Math.floor(n / 10)]} ${ONES[n % 10]}` : TENS[n / 10]!;
}

/** The comparison keys of one written word: "I'm" → ["i", "am"], "10" → ["ten"], "Hello," → ["hello"]. */
export function keysOf(word: string): string[] {
  const w = word.toLowerCase().replace(/[’‘`]/g, "'").replace(/^[^\p{L}\p{N}']+|[^\p{L}\p{N}']+$/gu, "").replace(/^'+|'+$/g, "");
  if (!w) return [];
  const expanded = CONTRACTIONS[w];
  if (expanded) return expanded.split(" ");
  if (/^\d+$/.test(w)) return (numberWords(Number(w)) ?? w).split(" ");
  // Hyphenated words are compared part by part: "well-known" = "well known".
  return w.replace(/'s$/, "s").replace(/'/g, "").split(/[-–—/]+/).filter(Boolean);
}

export type WordStatus = "ok" | "miss";

export interface Comparison {
  /** The target sentence, word by word as written, each marked heard/typed right or missed. */
  tokens: { text: string; status: WordStatus }[];
  /** Words the learner added that aren't in the target. */
  extra: string[];
  correct: number;
  total: number;
  /** 0–100 */
  accuracy: number;
}

function close(a: string, b: string) {
  // Speech recognition spells some words its own way (colour/color, grey/gray): one letter apart is the same word.
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const rest = (x: string, y: string) => x.slice(i + 1) === y.slice(i + 1) || x.slice(i + 1) === y.slice(i) || x.slice(i) === y.slice(i + 1);
  return rest(a, b);
}

/**
 * Align the learner's words with the target (longest common subsequence) and mark each target word.
 * `fuzzy` accepts near spellings, for speech recognition; dictation stays exact because spelling is the point.
 */
export function compareWords(target: string, attempt: string, { fuzzy = false } = {}): Comparison {
  const display = target.split(/\s+/).filter(Boolean);
  const tKeys: { key: string; token: number }[] = [];
  display.forEach((text, token) => keysOf(text).forEach((key) => tKeys.push({ key, token })));
  const aRaw: { key: string; word: string }[] = [];
  for (const word of attempt.split(/\s+/).filter(Boolean)) for (const key of keysOf(word)) aRaw.push({ key, word });

  const n = tKeys.length, m = aRaw.length;
  const same = (i: number, j: number) => (fuzzy ? close(tKeys[i]!.key, aRaw[j]!.key) : tKeys[i]!.key === aRaw[j]!.key);
  const dp = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i]![j] = same(i, j) ? dp[i + 1]![j + 1]! + 1 : Math.max(dp[i + 1]![j]!, dp[i]![j + 1]!);

  const matchedKey = new Array<boolean>(n).fill(false);
  const matchedAttempt = new Array<boolean>(m).fill(false);
  for (let i = 0, j = 0; i < n && j < m; ) {
    if (same(i, j)) {
      matchedKey[i] = true;
      matchedAttempt[j] = true;
      i++;
      j++;
    } else if (dp[i + 1]![j]! >= dp[i]![j + 1]!) i++;
    else j++;
  }

  // A written word counts as right only when every part of it matched ("I'm" needs both "i" and "am").
  const tokens = display.map((text, token) => {
    const parts = tKeys.map((k, i) => (k.token === token ? matchedKey[i] : null)).filter((v) => v !== null);
    return { text, status: (parts.length > 0 && parts.every(Boolean) ? "ok" : "miss") as WordStatus };
  });
  const scored = tokens.filter((_, token) => tKeys.some((k) => k.token === token));
  const correct = scored.filter((t) => t.status === "ok").length;
  const extra: string[] = [];
  aRaw.forEach((a, j) => {
    if (!matchedAttempt[j] && extra[extra.length - 1] !== a.word) extra.push(a.word);
  });
  const total = scored.length;
  // Extra words cost a little too, so typing every word you can think of doesn't score 100%.
  const accuracy = total ? Math.max(0, Math.round(((correct - extra.length * 0.5) / total) * 100)) : 0;
  return { tokens, extra, correct, total, accuracy: Math.min(100, accuracy) };
}
