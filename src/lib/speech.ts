"use client";

// Text-to-speech with the browser's built-in voices (free, works offline on phones).

export type Accent = "us" | "uk";

let cachedVoices: SpeechSynthesisVoice[] = [];

function voices(): SpeechSynthesisVoice[] {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return [];
  const list = window.speechSynthesis.getVoices();
  if (list.length) cachedVoices = list;
  return cachedVoices;
}

if (typeof window !== "undefined" && "speechSynthesis" in window) {
  // Voices load asynchronously in Chrome.
  window.speechSynthesis.addEventListener?.("voiceschanged", () => voices());
}

/** The most natural-sounding English voice for the accent: "natural"/neural and well-known voices first. */
function pickVoice(accent: Accent): SpeechSynthesisVoice | undefined {
  const lang = accent === "uk" ? "en-GB" : "en-US";
  const list = voices().filter((v) => v.lang.replace("_", "-").toLowerCase().startsWith(lang.toLowerCase()));
  const rank = (v: SpeechSynthesisVoice) =>
    /natural|neural|online/i.test(v.name) ? 0 : /google|samantha|daniel|aria|jenny|libby|sonia|alex/i.test(v.name) ? 1 : v.localService ? 3 : 2;
  return list.sort((a, b) => rank(a) - rank(b))[0];
}

export function canSpeak() {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

/** Read text aloud. Calls onEnd when finished (or stopped). */
export function speakText(text: string, { rate = 1, accent = "us", onEnd }: { rate?: number; accent?: Accent; onEnd?: () => void } = {}) {
  if (!canSpeak()) return onEnd?.();
  try {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = accent === "uk" ? "en-GB" : "en-US";
    const v = pickVoice(accent);
    if (v) u.voice = v;
    u.rate = rate;
    u.onend = () => onEnd?.();
    u.onerror = () => onEnd?.();
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
  } catch {
    onEnd?.();
  }
}

export function stopSpeaking() {
  if (canSpeak()) window.speechSynthesis.cancel();
}

/**
 * iOS Safari only speaks after a first utterance started by a tap. Call this inside a click handler
 * (e.g. "Start") so later replies that arrive asynchronously can be read aloud.
 */
export function unlockSpeech() {
  if (!canSpeak()) return;
  try {
    const u = new SpeechSynthesisUtterance(" ");
    u.volume = 0;
    window.speechSynthesis.speak(u);
  } catch {}
}
