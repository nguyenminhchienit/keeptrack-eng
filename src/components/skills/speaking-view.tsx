"use client";

import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { ArrowRight, Lightbulb, MessageCircleQuestion, MessagesSquare, RotateCcw, Shuffle, Sparkles, Volume2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Skeleton } from "@/components/ui/misc";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/primitives";
import { AiNotReady } from "@/components/vocabulary/generate-dialog";
import { ResultCard } from "@/components/practice/result-card";
import { useAction } from "@/hooks/use-action";
import { transcribe, useRecorder } from "@/hooks/use-recorder";
import { speakText, stopSpeaking, type Accent } from "@/lib/speech";
import type { CefrLevel } from "@/features/vocabulary/ai";
import type { ExplainLanguage, PracticeGrade } from "@/features/practice/ai";
import { SENTENCE_BANK, SPEAKING_TOPICS, type PracticeSentence } from "@/features/skills/bank";
import { compareWords, type Comparison } from "@/features/skills/compare";
import { checkSpeakingAction, generateListeningSetAction } from "@/features/skills/actions";
import { ACCENT_OPTIONS, AccuracyRing, ComparedSentence, EXPLAIN_OPTIONS, LABEL, LevelSelect, Segmented, usePracticePrefs } from "./shared";
import { RecordControl } from "./record-control";
import { ConversationPractice } from "./conversation-practice";

export function SpeakingView({ defaultLevel, aiReady }: { defaultLevel: CefrLevel; aiReady: boolean }) {
  const prefs = usePracticePrefs(defaultLevel);
  useEffect(() => stopSpeaking, []);
  return (
    <div className="space-y-5">
      {!aiReady && <AiNotReady />}
      <Tabs defaultValue="read">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <TabsList className="shrink-0">
            <TabsTrigger value="read">
              <Volume2 /> Read aloud
            </TabsTrigger>
            <TabsTrigger value="answer">
              <MessageCircleQuestion /> <span className="sm:hidden">Answer</span>
              <span className="hidden sm:inline">Answer a question</span>
            </TabsTrigger>
            <TabsTrigger value="chat">
              <MessagesSquare /> <span className="sm:hidden">Chat</span>
              <span className="hidden sm:inline">Conversation</span>
            </TabsTrigger>
          </TabsList>
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <LevelSelect value={prefs.level} onChange={prefs.setLevel} />
            <Segmented label="Accent" value={prefs.accent} options={ACCENT_OPTIONS} onChange={prefs.setAccent} />
          </div>
        </div>
        <TabsContent value="read">
          <ReadAloud key={prefs.level} level={prefs.level} accent={prefs.accent} aiReady={aiReady} />
        </TabsContent>
        <TabsContent value="answer">
          <AnswerQuestion key={prefs.level} level={prefs.level} explainIn={prefs.explainIn} setExplainIn={prefs.setExplainIn} aiReady={aiReady} />
        </TabsContent>
        <TabsContent value="chat">
          <ConversationPractice key={prefs.level} level={prefs.level} accent={prefs.accent} explainIn={prefs.explainIn} setExplainIn={prefs.setExplainIn} aiReady={aiReady} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

// ── Read aloud: say a sentence, see which words were understood ─────

function ReadAloud({ level, accent, aiReady }: { level: CefrLevel; accent: Accent; aiReady: boolean }) {
  const [items, setItems] = useState<PracticeSentence[]>(SENTENCE_BANK[level]);
  const [index, setIndex] = useState(0);
  const [heard, setHeard] = useState<string | null>(null);
  const [result, setResult] = useState<Comparison | null>(null);
  const [busy, setBusy] = useState(false);
  const recorder = useRecorder(30);
  const gen = useAction();
  const used = useRef<string[]>([]);
  const item = items[index % items.length]!;

  // When a recording finishes, send it for speech-to-text and score it.
  useEffect(() => {
    if (recorder.state !== "done" || !recorder.blob) return;
    let cancelled = false;
    setBusy(true);
    transcribe(recorder.blob)
      .then((text) => {
        if (cancelled) return;
        setHeard(text);
        setResult(compareWords(item.en, text, { fuzzy: true }));
      })
      .catch((e: Error) => toast.error(e.message))
      .finally(() => {
        if (!cancelled) setBusy(false);
        recorder.reset();
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recorder.state, recorder.blob]);

  function go(i: number) {
    stopSpeaking();
    setIndex(i);
    setHeard(null);
    setResult(null);
  }

  async function newSet() {
    const res = await gen.run(() => generateListeningSetAction({ level, avoid: used.current }), { success: false });
    if (res.ok && res.data) {
      used.current = [...used.current, ...res.data.map((s) => s.en)].slice(-80);
      setItems(res.data);
      go(0);
    }
  }

  const missed = result?.tokens.filter((t) => t.status === "miss").map((t) => t.text.replace(/[^\p{L}\p{N}'’-]/gu, "")).filter(Boolean) ?? [];

  return (
    <section className="space-y-5 rounded-2xl border bg-card p-4 sm:p-6" aria-label="Read aloud">
      <div className="flex items-center justify-between gap-2">
        <p className={LABEL}>
          Sentence {(index % items.length) + 1} / {items.length}
        </p>
        <Button size="sm" variant="ghost" onClick={newSet} loading={gen.pending} disabled={!aiReady}>
          <Sparkles /> New sentences
        </Button>
      </div>

      <div className="space-y-2 text-center">
        {result ? <ComparedSentence result={result} className="text-xl sm:text-2xl" /> : <p className="text-xl font-medium leading-relaxed sm:text-2xl" data-testid="read-sentence">{item.en}</p>}
        <p className="text-sm text-muted-foreground">{item.vi}</p>
        <Button size="sm" variant="outline" onClick={() => speakText(item.en, { accent, rate: 0.9 })}>
          <Volume2 /> Listen first
        </Button>
      </div>

      {!result && <RecordControl recorder={recorder} disabled={!aiReady} max={30} busy={busy} />}

      {result && (
        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="space-y-4" data-testid="read-result">
          <div className="flex items-center gap-4 rounded-xl bg-muted/50 p-3">
            <AccuracyRing value={result.accuracy} />
            <div className="min-w-0 text-sm">
              <p className="font-medium">{result.accuracy >= 90 ? "Clear and easy to understand!" : result.accuracy >= 60 ? "Good — a few words weren't clear." : "Keep practising — listen and try again."}</p>
              <p className="mt-0.5 text-muted-foreground">
                <span className={LABEL}>We heard</span> “{heard || "…"}”
              </p>
            </div>
          </div>
          {missed.length > 0 && (
            <div className="space-y-1.5">
              <p className={LABEL}>Practise these words</p>
              <div className="flex flex-wrap gap-1.5">
                {missed.map((w, i) => (
                  <button key={i} type="button" onClick={() => speakText(w, { accent, rate: 0.8 })} className="inline-flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-sm hover:bg-accent">
                    <Volume2 className="size-3.5" /> {w}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => go(index)}>
              <RotateCcw /> Try again
            </Button>
            <Button onClick={() => go(index + 1)} className="ml-auto">
              Next sentence <ArrowRight />
            </Button>
          </div>
        </motion.div>
      )}
    </section>
  );
}

// ── Answer a question out loud, get feedback ─────────

function AnswerQuestion({ level, explainIn, setExplainIn, aiReady }: { level: CefrLevel; explainIn: ExplainLanguage; setExplainIn: (e: ExplainLanguage) => void; aiReady: boolean }) {
  const topics = SPEAKING_TOPICS[level];
  const [index, setIndex] = useState(0);
  const [hint, setHint] = useState(false);
  const [transcript, setTranscript] = useState<string | null>(null);
  const [grade, setGrade] = useState<(PracticeGrade & { onTopic: boolean }) | null>(null);
  const [busy, setBusy] = useState(false);
  const recorder = useRecorder(60);
  const check = useAction();
  const topic = topics[index % topics.length]!;

  useEffect(() => {
    if (recorder.state !== "done" || !recorder.blob) return;
    let cancelled = false;
    setBusy(true);
    transcribe(recorder.blob)
      .then(async (text) => {
        if (cancelled) return;
        setTranscript(text);
        if (text.trim().split(/\s+/).length < 2) {
          toast.error("We couldn't hear an answer. Speak a little louder and longer, then try again.");
          return;
        }
        const res = await check.run(() => checkSpeakingAction({ level, question: topic.question, transcript: text, explainIn }), { success: false });
        if (res.ok && res.data && !cancelled) setGrade(res.data);
      })
      .catch((e: Error) => toast.error(e.message))
      .finally(() => {
        if (!cancelled) setBusy(false);
        recorder.reset();
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recorder.state, recorder.blob]);

  function go(i: number) {
    setIndex(i);
    setHint(false);
    setTranscript(null);
    setGrade(null);
  }

  const working = busy || check.pending;
  return (
    <section className="space-y-5 rounded-2xl border bg-card p-4 sm:p-6" aria-label="Answer a question">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className={LABEL}>
          Question {(index % topics.length) + 1} / {topics.length}
        </p>
        <div className="flex items-center gap-1">
          <Segmented label="Explanation language" value={explainIn} options={EXPLAIN_OPTIONS} onChange={setExplainIn} />
          <Button size="icon-sm" variant="ghost" aria-label="Random question" onClick={() => go(Math.floor(Math.random() * topics.length))}>
            <Shuffle />
          </Button>
        </div>
      </div>

      <div className="space-y-2 text-center">
        <p className="text-xl font-semibold leading-snug sm:text-2xl" data-testid="speaking-question">
          {topic.question}
        </p>
        {hint ? (
          <p className="text-sm text-muted-foreground">{topic.vi}</p>
        ) : (
          <button type="button" onClick={() => setHint(true)} className="inline-flex cursor-pointer items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
            <Lightbulb className="size-3.5" /> Vietnamese hint
          </button>
        )}
        <p className="text-xs text-muted-foreground">Answer in 3–5 sentences (up to 1 minute).</p>
      </div>

      {!grade && !working && <RecordControl recorder={recorder} disabled={!aiReady} max={60} busy={false} />}
      {working && (
        <div className="space-y-2" aria-live="polite">
          <p className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
            <Sparkles className="size-4 animate-pulse" /> {busy && !transcript ? "Listening to your answer…" : "Checking your answer…"}
          </p>
          <Skeleton className="h-28 w-full rounded-2xl" />
        </div>
      )}

      {transcript && (grade || !working) && (
        <div className="rounded-xl bg-muted/60 px-3 py-2 text-sm">
          <span className={LABEL}>What you said</span>
          <p className="mt-0.5">{transcript || "…"}</p>
        </div>
      )}

      {grade && (
        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="space-y-3">
          {!grade.onTopic && (
            <Badge variant="destructive">
              <X /> Doesn&apos;t answer the question
            </Badge>
          )}
          <ResultCard grade={grade} original={transcript ?? ""} />
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => go(index)}>
              <RotateCcw /> Try again
            </Button>
            <Button onClick={() => go(index + 1)} className="ml-auto">
              Next question <ArrowRight />
            </Button>
          </div>
        </motion.div>
      )}
    </section>
  );
}
