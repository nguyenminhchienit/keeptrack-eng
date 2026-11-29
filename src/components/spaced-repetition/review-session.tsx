"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { toast } from "sonner";
import { BookMarked, CheckCircle2, PartyPopper, Play, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/misc";
import { Progress } from "@/components/ui/primitives";
import { FlipCard } from "@/components/vocabulary/flip-card";
import { reviewVocabularyAction } from "@/features/vocabulary/actions";
import { formatInterval, previewIntervals } from "@/features/vocabulary/sm2";
import type { ReviewCard } from "@/features/vocabulary/queries";
import type { ReviewRating } from "@/lib/constants";
import { cn } from "@/lib/utils";

const RATINGS: { rating: ReviewRating; label: string; key: string; className: string }[] = [
  { rating: "AGAIN", label: "Again", key: "1", className: "border-destructive/40 text-destructive hover:bg-destructive/10" },
  { rating: "HARD", label: "Hard", key: "2", className: "border-warning/60 text-[oklch(0.5_0.12_70)] hover:bg-warning/10 dark:text-warning" },
  { rating: "GOOD", label: "Good", key: "3", className: "border-primary/50 text-primary hover:bg-primary/10" },
  { rating: "EASY", label: "Easy", key: "4", className: "border-success/50 text-success hover:bg-success/10" },
];

const NEW_PER_SESSION = 20;

/** SM-2 review session: due + overdue first, then up to 20 new words. "Again" cards return at the end once. */
export function ReviewSession({ due, fresh, completedToday }: { due: ReviewCard[]; fresh: ReviewCard[]; completedToday: number }) {
  // Snapshot the queue when the session starts so server revalidation never reshuffles it mid-session.
  const initialQueue = useMemo(() => [...due, ...fresh.slice(0, NEW_PER_SESSION)], [due, fresh]);
  const [started, setStarted] = useState(false);
  const [queue, setQueue] = useState<ReviewCard[]>([]);
  const [states, setStates] = useState<Record<string, Pick<ReviewCard, "easeFactor" | "intervalDays" | "repetitions" | "lapses">>>({});
  const [requeued, setRequeued] = useState<Set<string>>(new Set());
  const [pos, setPos] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [busy, setBusy] = useState(false);
  const [tally, setTally] = useState<Record<ReviewRating, number>>({ AGAIN: 0, HARD: 0, GOOD: 0, EASY: 0 });
  const [startedAt, setStartedAt] = useState(0);

  const current = started ? queue[pos] : undefined;
  const state = current ? states[current.id] ?? current : null;
  const preview = state ? previewIntervals(state) : null;
  const finished = started && pos >= queue.length;

  const start = () => {
    setQueue(initialQueue);
    setStates({});
    setRequeued(new Set());
    setPos(0);
    setFlipped(false);
    setTally({ AGAIN: 0, HARD: 0, GOOD: 0, EASY: 0 });
    setStartedAt(Date.now());
    setStarted(true);
  };

  const rate = async (rating: ReviewRating) => {
    if (!current || busy) return;
    setBusy(true);
    try {
      const res = await reviewVocabularyAction({ vocabularyId: current.id, rating });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      if (res.data) setStates((s) => ({ ...s, [current.id]: res.data! }));
      setTally((t) => ({ ...t, [rating]: t[rating] + 1 }));
      if (rating === "AGAIN" && !requeued.has(current.id)) {
        setQueue((q) => [...q, current]);
        setRequeued((r) => new Set(r).add(current.id));
      }
      setFlipped(false);
      setPos((p) => p + 1);
    } catch {
      toast.error("Network error. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (!started || finished) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT")) return;
      if (e.key === " ") {
        e.preventDefault();
        setFlipped((f) => !f);
      } else if (flipped) {
        const r = RATINGS.find((x) => x.key === e.key);
        if (r) void rate(r.rating);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (!started) {
    if (!initialQueue.length) {
      return completedToday > 0 ? (
        <EmptyState icon={CheckCircle2} title="All caught up for today" description={`You reviewed ${completedToday} word(s) today. Come back tomorrow for your next reviews.`} />
      ) : (
        <EmptyState
          icon={BookMarked}
          title="Nothing to review"
          description="Add vocabulary to start spaced repetition. New words appear here automatically."
          action={
            <Button size="sm" asChild>
              <Link href="/vocabulary">Add vocabulary</Link>
            </Button>
          }
        />
      );
    }
    return (
      <div className="flex flex-col items-center gap-4 rounded-xl border bg-card px-6 py-10 text-center">
        <div className="flex gap-6 text-sm">
          <div>
            <p className="text-2xl font-semibold tabular-nums">{due.length}</p>
            <p className="text-xs text-muted-foreground">due</p>
          </div>
          <div>
            <p className="text-2xl font-semibold tabular-nums">{Math.min(fresh.length, NEW_PER_SESSION)}</p>
            <p className="text-xs text-muted-foreground">new</p>
          </div>
          <div>
            <p className="text-2xl font-semibold tabular-nums">{completedToday}</p>
            <p className="text-xs text-muted-foreground">done today</p>
          </div>
        </div>
        <Button size="lg" onClick={start}>
          <Play /> Start review ({initialQueue.length})
        </Button>
        <p className="text-xs text-muted-foreground">Space flips the card · 1–4 rate it after flipping</p>
      </div>
    );
  }

  if (finished) {
    const total = Object.values(tally).reduce((a, b) => a + b, 0);
    const minutes = Math.max(1, Math.round((Date.now() - startedAt) / 60000));
    return (
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col items-center gap-4 rounded-xl border bg-card px-6 py-10 text-center">
        <PartyPopper className="size-10 text-primary" />
        <div>
          <p className="text-lg font-semibold">Session complete</p>
          <p className="text-sm text-muted-foreground">
            {total} review(s) in about {minutes} min
          </p>
        </div>
        <div className="grid w-full max-w-md grid-cols-4 gap-2">
          {RATINGS.map((r) => (
            <div key={r.rating} className={cn("rounded-lg border px-2 py-2", r.className)}>
              <p className="text-lg font-semibold tabular-nums">{tally[r.rating]}</p>
              <p className="text-[11px]">{r.label}</p>
            </div>
          ))}
        </div>
        <Button variant="outline" onClick={() => setStarted(false)}>
          <RotateCcw /> Back to overview
        </Button>
      </motion.div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex items-center gap-3">
        <Progress value={(pos / queue.length) * 100} className="h-1.5" />
        <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
          {pos + 1}/{queue.length}
        </span>
      </div>
      {current && (
        <>
          <p className="text-center text-xs text-muted-foreground">
            {current.nextReviewAt ? (requeued.has(current.id) && pos >= initialQueue.length ? "Relearning" : "Review") : "New word"}
          </p>
          <AnimatePresence mode="wait">
            <motion.div key={`${current.id}-${pos}`} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.18 }}>
              <FlipCard card={current} flipped={flipped} onFlip={() => setFlipped((f) => !f)} />
            </motion.div>
          </AnimatePresence>
          {flipped && preview ? (
            <div className="grid grid-cols-4 gap-2">
              {RATINGS.map((r) => (
                <button
                  key={r.rating}
                  disabled={busy}
                  onClick={() => void rate(r.rating)}
                  className={cn("flex cursor-pointer flex-col items-center rounded-lg border bg-card px-2 py-2.5 text-sm font-medium transition disabled:opacity-50", r.className)}
                >
                  {r.label}
                  <span className="text-[11px] font-normal opacity-80">{formatInterval(preview[r.rating])}</span>
                </button>
              ))}
            </div>
          ) : (
            <Button className="w-full" size="lg" onClick={() => setFlipped(true)}>
              Show answer
            </Button>
          )}
        </>
      )}
    </div>
  );
}
