"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { NativeSelect } from "@/components/ui/misc";
import { cn } from "@/lib/utils";
import { CEFR_LABELS, CEFR_LEVELS, type CefrLevel } from "@/features/vocabulary/ai";
import type { ExplainLanguage } from "@/features/practice/ai";
import type { Comparison } from "@/features/skills/compare";
import type { Accent } from "@/lib/speech";

// Shared by every practice page (the same keys as Sentence Practice, so the level follows you).
const LEVEL_KEY = "kt-practice-level";
const EXPLAIN_KEY = "kt-practice-explain";
const ACCENT_KEY = "kt-practice-accent";

function readPref(key: string) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}
function writePref(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {}
}

export function usePracticePrefs(defaultLevel: CefrLevel) {
  const [level, setLevelState] = useState<CefrLevel>(defaultLevel);
  const [explainIn, setExplainState] = useState<ExplainLanguage>("vi");
  const [accent, setAccentState] = useState<Accent>("us");
  useEffect(() => {
    const l = readPref(LEVEL_KEY);
    if (l && (CEFR_LEVELS as readonly string[]).includes(l)) setLevelState(l as CefrLevel);
    if (readPref(EXPLAIN_KEY) === "en") setExplainState("en");
    if (readPref(ACCENT_KEY) === "uk") setAccentState("uk");
  }, []);
  return {
    level,
    setLevel: (l: CefrLevel) => (setLevelState(l), writePref(LEVEL_KEY, l)),
    explainIn,
    setExplainIn: (e: ExplainLanguage) => (setExplainState(e), writePref(EXPLAIN_KEY, e)),
    accent,
    setAccent: (a: Accent) => (setAccentState(a), writePref(ACCENT_KEY, a)),
  };
}

export function BackToPractice() {
  return (
    <Link href="/practice" className="inline-flex items-center gap-1 text-[13px] text-muted-foreground hover:text-foreground">
      <ArrowLeft className="size-3.5" /> Practice
    </Link>
  );
}

export function LevelSelect({ value, onChange }: { value: CefrLevel; onChange: (l: CefrLevel) => void }) {
  return (
    <div className="w-full min-w-0 sm:w-52">
      <NativeSelect aria-label="Practice level" value={value} onChange={(e) => onChange(e.target.value as CefrLevel)}>
        {CEFR_LEVELS.map((l) => (
          <option key={l} value={l}>
            {CEFR_LABELS[l]}
          </option>
        ))}
      </NativeSelect>
    </div>
  );
}

export function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string; title?: string }[]; onChange: (v: T) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex h-10 shrink-0 items-center rounded-xl border p-1 text-xs">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          title={o.title}
          onClick={() => onChange(o.value)}
          className={cn("h-full cursor-pointer rounded-lg px-2.5 font-medium transition-colors", value === o.value ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground")}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export const ACCENT_OPTIONS: { value: Accent; label: string; title: string }[] = [
  { value: "us", label: "US", title: "American accent" },
  { value: "uk", label: "UK", title: "British accent" },
];

export const EXPLAIN_OPTIONS: { value: ExplainLanguage; label: string; title: string }[] = [
  { value: "vi", label: "Giải thích: VI", title: "Explain in Vietnamese" },
  { value: "en", label: "EN", title: "Explain in English" },
];

export function accuracyTone(pct: number) {
  return pct >= 90 ? "good" : pct >= 60 ? "ok" : "bad";
}

const RING = { good: "var(--success)", ok: "var(--warning)", bad: "var(--destructive)" } as const;

export function AccuracyRing({ value, size = 64 }: { value: number; size?: number }) {
  const r = (size - 6) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} aria-label={`Accuracy ${value}%`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--muted)" strokeWidth={5} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={RING[accuracyTone(value)]}
          strokeWidth={5}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - value / 100)}
          className="transition-[stroke-dashoffset] duration-700"
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-sm font-semibold tabular-nums">{value}%</span>
    </div>
  );
}

/** The target sentence with each word marked: green = right, red = missed or wrong. */
export function ComparedSentence({ result, className }: { result: Comparison; className?: string }) {
  return (
    <p className={cn("text-lg leading-relaxed", className)} data-testid="compared-sentence">
      {result.tokens.map((t, i) => (
        <span key={i}>
          <span className={t.status === "ok" ? "text-success" : "rounded bg-destructive/10 px-0.5 font-medium text-destructive underline decoration-wavy decoration-destructive/60 underline-offset-4"}>{t.text}</span>{" "}
        </span>
      ))}
    </p>
  );
}

export const LABEL = "text-[11px] font-medium uppercase tracking-wide text-muted-foreground";
