"use client";

import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { ArrowRight, Eye, Headphones, RotateCcw, Snail, Sparkles, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/misc";
import { AiNotReady } from "@/components/vocabulary/generate-dialog";
import { useAction } from "@/hooks/use-action";
import { cn } from "@/lib/utils";
import { speakText, stopSpeaking } from "@/lib/speech";
import { type CefrLevel } from "@/features/vocabulary/ai";
import { SENTENCE_BANK, type PracticeSentence } from "@/features/skills/bank";
import { compareWords, type Comparison } from "@/features/skills/compare";
import { generateListeningSetAction } from "@/features/skills/actions";
import { ACCENT_OPTIONS, AccuracyRing, ComparedSentence, LABEL, LevelSelect, Segmented, accuracyTone, usePracticePrefs } from "./shared";

const SPEEDS = [
  { value: "0.75", label: "0.75×" },
  { value: "1", label: "1×" },
];

type Done = { en: string; accuracy: number };

export function ListeningView({ defaultLevel, aiReady }: { defaultLevel: CefrLevel; aiReady: boolean }) {
  const prefs = usePracticePrefs(defaultLevel);
  const { level, accent } = prefs;
  const [speed, setSpeed] = useState("1");
  const [items, setItems] = useState<PracticeSentence[]>(SENTENCE_BANK[defaultLevel]);
  const [fromAi, setFromAi] = useState(false);
  const [topic, setTopic] = useState("");
  const [index, setIndex] = useState(0);
  const [answer, setAnswer] = useState("");
  const [result, setResult] = useState<Comparison | null>(null);
  const [done, setDone] = useState<Done[]>([]);
  const [speaking, setSpeaking] = useState(false);
  const [plays, setPlays] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const gen = useAction();
  const used = useRef<string[]>([]);

  // A new level starts over with that level's built-in sentences.
  useEffect(() => {
    restart(SENTENCE_BANK[level], false);
  }, [level]);
  useEffect(() => stopSpeaking, []);

  const item = items[index];
  const finished = index >= items.length;

  function restart(next: PracticeSentence[], ai: boolean) {
    stopSpeaking();
    setItems(next);
    setFromAi(ai);
    setIndex(0);
    setAnswer("");
    setResult(null);
    setDone([]);
    setPlays(0);
  }

  function play(rate = Number(speed)) {
    if (!item) return;
    setSpeaking(true);
    setPlays((p) => p + 1);
    speakText(item.en, { rate, accent, onEnd: () => setSpeaking(false) });
    input.current?.focus();
  }

  function check(reveal = false) {
    if (!item) return;
    const r = compareWords(item.en, reveal ? "" : answer);
    setResult(r);
    setDone((d) => [...d, { en: item.en, accuracy: r.accuracy }]);
  }

  function next() {
    setIndex((i) => i + 1);
    setAnswer("");
    setResult(null);
    setPlays(0);
  }

  // Play each new sentence by itself (the learner has already interacted, so browsers allow it).
  useEffect(() => {
    if (index > 0 && items[index]) play();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, items]);

  async function newSet() {
    const res = await gen.run(() => generateListeningSetAction({ level, topic: topic || null, avoid: used.current }), { success: false });
    if (res.ok && res.data) {
      used.current = [...used.current, ...res.data.map((s) => s.en)].slice(-80);
      restart(res.data, true);
    }
  }

  const avg = done.length ? Math.round(done.reduce((a, d) => a + d.accuracy, 0) / done.length) : 0;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <LevelSelect value={level} onChange={prefs.setLevel} />
        <Segmented label="Accent" value={accent} options={ACCENT_OPTIONS} onChange={prefs.setAccent} />
        <Segmented label="Speed" value={speed} options={SPEEDS} onChange={setSpeed} />
      </div>

      <section className="flex flex-col gap-2 rounded-2xl border bg-card p-3 sm:flex-row sm:items-center">
        <p className="flex-1 px-1 text-xs text-muted-foreground">
          {fromAi ? `${items.length} new sentences from AI` : `${items.length} built-in sentences`} · {level}
        </p>
        <div className="flex gap-2">
          <Input value={topic} onChange={(e) => setTopic(e.target.value)} maxLength={80} placeholder="Topic (optional)" aria-label="Topic" className="h-9 sm:w-48" />
          <Button size="sm" variant="outline" onClick={newSet} loading={gen.pending} disabled={!aiReady} className="shrink-0">
            <Sparkles /> <span className="hidden sm:inline">New sentences</span><span className="sm:hidden">New</span>
          </Button>
        </div>
      </section>
      {!aiReady && <AiNotReady />}

      {finished ? (
        <motion.section initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-4 rounded-2xl border bg-card p-5 sm:p-6" aria-label="Results">
          <div className="flex items-center gap-4">
            <AccuracyRing value={avg} size={72} />
            <div>
              <p className="text-lg font-semibold">Set complete</p>
              <p className="text-sm text-muted-foreground">Average accuracy over {done.length} sentences</p>
            </div>
          </div>
          <ul className="space-y-1.5">
            {done.map((d, i) => (
              <li key={i} className="flex items-center justify-between gap-3 rounded-xl border px-3 py-2 text-sm">
                <span className="min-w-0 truncate">{d.en}</span>
                <span className={cn("shrink-0 font-semibold tabular-nums", { good: "text-success", ok: "text-warning", bad: "text-destructive" }[accuracyTone(d.accuracy)])}>{d.accuracy}%</span>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => restart(items, fromAi)}>
              <RotateCcw /> Practise again
            </Button>
            <Button onClick={newSet} loading={gen.pending} disabled={!aiReady}>
              <Sparkles /> New sentences
            </Button>
          </div>
        </motion.section>
      ) : item ? (
        <section className="space-y-4 rounded-2xl border bg-card p-4 sm:p-6" aria-label="Dictation">
          <div className="flex items-center justify-between">
            <p className={LABEL}>
              Sentence {index + 1} / {items.length}
            </p>
            <p className="text-xs text-muted-foreground">{plays ? `Played ${plays}×` : "Listen, then type"}</p>
          </div>

          <div className="flex items-center justify-center gap-4 py-2">
            <button
              type="button"
              onClick={() => play()}
              aria-label="Play sentence"
              className={cn(
                "flex size-20 cursor-pointer items-center justify-center rounded-full bg-foreground text-background shadow-lg transition-transform hover:scale-105 active:scale-95",
                speaking && "animate-pulse",
              )}
            >
              <Volume2 className="size-8" />
            </button>
            <button
              type="button"
              onClick={() => play(0.6)}
              aria-label="Play slowly"
              className="flex size-12 cursor-pointer items-center justify-center rounded-full border text-muted-foreground transition hover:bg-accent hover:text-foreground"
              title="Slow"
            >
              <Snail className="size-5" />
            </button>
          </div>

          {!result ? (
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                if (answer.trim()) check();
              }}
            >
              <Field label="Type what you hear" htmlFor="dictation-answer">
                <Input id="dictation-answer" ref={input} value={answer} onChange={(e) => setAnswer(e.target.value)} autoComplete="off" autoCapitalize="off" spellCheck={false} placeholder="…" />
              </Field>
              <div className="flex gap-2">
                <Button type="button" variant="ghost" onClick={() => check(true)}>
                  <Eye /> Show answer
                </Button>
                <Button type="submit" disabled={!answer.trim()} className="ml-auto">
                  Check
                </Button>
              </div>
            </form>
          ) : (
            <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="space-y-4" data-testid="dictation-result">
              <div className="flex items-start gap-4">
                <AccuracyRing value={result.accuracy} />
                <div className="min-w-0 space-y-1">
                  <ComparedSentence result={result} />
                  <p className="text-sm text-muted-foreground">{item.vi}</p>
                </div>
              </div>
              {answer.trim() && (
                <div className="rounded-xl bg-muted/60 px-3 py-2 text-sm">
                  <span className={LABEL}>You typed</span>
                  <p className="mt-0.5">{answer}</p>
                  {result.extra.length > 0 && <p className="mt-1 text-xs text-muted-foreground">Not in the sentence: {result.extra.join(", ")}</p>}
                </div>
              )}
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => play()}>
                  <Headphones /> Listen again
                </Button>
                <Button onClick={next} className="ml-auto" autoFocus>
                  {index + 1 < items.length ? "Next sentence" : "See results"} <ArrowRight />
                </Button>
              </div>
            </motion.div>
          )}
        </section>
      ) : null}
    </div>
  );
}
