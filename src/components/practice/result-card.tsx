"use client";

import { motion } from "framer-motion";
import { ArrowRight, Check, Lightbulb, Volume2, X } from "lucide-react";
import { Badge } from "@/components/ui/misc";
import { cn } from "@/lib/utils";
import { scoreTone, type PracticeGrade } from "@/features/practice/ai";

export function speak(text: string) {
  try {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "en-US";
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
  } catch {}
}

export function SpeakButton({ text, className }: { text: string; className?: string }) {
  return (
    <button
      type="button"
      onClick={() => speak(text)}
      aria-label="Listen"
      className={cn(
        "inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
        className,
      )}
    >
      <Volume2 className="size-3.5" />
    </button>
  );
}

const TONE = {
  good: { ring: "var(--success)", label: "Excellent", text: "text-success" },
  ok: {
    ring: "var(--warning)",
    label: "Almost there",
    text: "text-[oklch(0.5_0.12_70)] dark:text-warning",
  },
  bad: {
    ring: "var(--destructive)",
    label: "Needs work",
    text: "text-destructive",
  },
} as const;

const MEANING = {
  full: { variant: "success", label: "Meaning is right" },
  partial: { variant: "warning", label: "Meaning partly right" },
  none: { variant: "destructive", label: "Wrong meaning" },
} as const;

export function ScoreRing({ score, size = 64 }: { score: number; size?: number }) {
  const tone = TONE[scoreTone(score)];
  const r = (size - 6) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} aria-label={`Score ${score} out of 10`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--muted)" strokeWidth={5} />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={tone.ring}
          strokeWidth={5}
          strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: c - (c * score) / 10 }}
          transition={{ duration: 0.7, ease: "easeOut" }}
        />
      </svg>
      <span className="absolute inset-0 flex items-baseline justify-center pt-[30%] font-semibold tabular-nums">
        <span className="text-xl leading-none">{score}</span>
        <span className="text-[10px] text-muted-foreground">/10</span>
      </span>
    </div>
  );
}

// Capitals and punctuation (apostrophes included) never count as changes.
const norm = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

/** Mark the words of `next` that are not in `prev` (word-level LCS). */
function diffWords(prev: string, next: string) {
  const a = prev.split(/\s+/).filter(Boolean).map(norm);
  const b = next.split(/\s+/).filter(Boolean);
  const bn = b.map(norm);
  const dp = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--) dp[i]![j] = a[i] === bn[j] ? dp[i + 1]![j + 1]! + 1 : Math.max(dp[i + 1]![j]!, dp[i]![j + 1]!);
  const out: { word: string; changed: boolean }[] = [];
  let i = 0;
  let j = 0;
  while (j < b.length) {
    if (i < a.length && a[i] === bn[j]) {
      out.push({ word: b[j]!, changed: false });
      i++;
      j++;
    } else if (i < a.length && dp[i + 1]![j]! >= dp[i]![j + 1]!) i++;
    else {
      out.push({ word: b[j]!, changed: true });
      j++;
    }
  }
  return out;
}

export function ResultCard({ grade, original, reference }: { grade: PracticeGrade; original: string; reference?: string }) {
  const tone = TONE[scoreTone(grade.score)];
  const unchanged = norm(grade.corrected.replace(/\s+/g, "")) === norm(original.replace(/\s+/g, ""));
  const diff = unchanged ? [] : diffWords(original, grade.corrected);
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="space-y-4 rounded-2xl border bg-card p-4 shadow-[var(--shadow-soft)] sm:p-5"
      data-testid="practice-result"
    >
      <div className="flex items-center gap-4">
        <ScoreRing score={grade.score} />
        <div className="min-w-0 space-y-1.5">
          <p className={cn("text-lg font-semibold tracking-tight", tone.text)}>{tone.label}</p>
          <div className="flex flex-wrap gap-1.5">
            {grade.usesStructure !== null && (
              <Badge variant={grade.usesStructure ? "success" : "destructive"}>
                {grade.usesStructure ? <Check /> : <X />} {grade.usesStructure ? "Uses the structure" : "Structure missing"}
              </Badge>
            )}
            {grade.meaning !== null && (
              <Badge variant={MEANING[grade.meaning].variant}>
                {grade.meaning === "full" ? <Check /> : <X />} {MEANING[grade.meaning].label}
              </Badge>
            )}
            {grade.mistakes.length > 0 && (
              <Badge variant="outline">
                {grade.mistakes.length} fix
                {grade.mistakes.length === 1 ? "" : "es"}
              </Badge>
            )}
          </div>
        </div>
      </div>

      {!unchanged && (
        <div className="space-y-1">
          <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Corrected</p>
          <p className="flex items-start gap-1 text-[15px] leading-relaxed">
            <span className="min-w-0 flex-1">
              {diff.map((d, i) => (
                <span key={i}>
                  {i > 0 && " "}
                  <span className={d.changed ? "rounded bg-success/15 px-0.5 font-medium text-success" : undefined}>{d.word}</span>
                </span>
              ))}
            </span>
            <SpeakButton text={grade.corrected} className="-mt-0.5" />
          </p>
        </div>
      )}

      {grade.mistakes.length > 0 && (
        <ul className="space-y-1.5">
          {grade.mistakes.map((m, i) => (
            <li key={i} className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 rounded-xl bg-muted/50 px-3 py-2 text-sm">
              {m.wrong && <span className="text-destructive line-through decoration-destructive/60">{m.wrong}</span>}
              {m.wrong && m.right && <ArrowRight className="size-3 shrink-0 self-center text-muted-foreground" />}
              {m.right && <span className="font-medium text-success">{m.right}</span>}
              {m.note && <span className="w-full text-xs text-muted-foreground sm:w-auto">— {m.note}</span>}
            </li>
          ))}
        </ul>
      )}

      {grade.explanation && <p className="text-sm leading-relaxed text-muted-foreground">{grade.explanation}</p>}

      {(grade.better || reference) && (
        <div className="space-y-2 border-t pt-3">
          {grade.better && (
            <p className="flex items-start gap-2 text-sm">
              <Lightbulb className="mt-0.5 size-4 shrink-0 text-warning" />
              <span className="min-w-0 flex-1">
                <span className="text-muted-foreground">More natural: </span>
                <span className="font-medium">{grade.better}</span>
              </span>
              <SpeakButton text={grade.better} className="-mt-1" />
            </p>
          )}
          {reference && (
            <p className="flex items-start gap-2 text-sm">
              <Check className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1">
                <span className="text-muted-foreground">Sample answer: </span>
                {reference}
              </span>
              <SpeakButton text={reference} className="-mt-1" />
            </p>
          )}
        </div>
      )}
    </motion.div>
  );
}
