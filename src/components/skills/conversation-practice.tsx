"use client";

import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { ArrowUpRight, Check, ClipboardCheck, Keyboard, Lightbulb, MessagesSquare, Mic, RotateCcw, Send, Sparkles, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/misc";
import { Progress } from "@/components/ui/primitives";
import { ScoreRing } from "@/components/practice/result-card";
import { useAction } from "@/hooks/use-action";
import { transcribe, useRecorder } from "@/hooks/use-recorder";
import { cn } from "@/lib/utils";
import { speakText, stopSpeaking, unlockSpeech, type Accent } from "@/lib/speech";
import type { CefrLevel } from "@/features/vocabulary/ai";
import type { ExplainLanguage } from "@/features/practice/ai";
import { MAX_TURNS, MIN_TURNS_TO_GRADE, SCENARIOS, TURN_MAX_CHARS, type ChatTurn, type ConversationEvaluation } from "@/features/skills/conversation";
import { conversationReplyAction, evaluateConversationAction } from "@/features/skills/actions";
import { EXPLAIN_OPTIONS, LABEL, Segmented } from "./shared";
import { RecordControl } from "./record-control";

type Phase = "setup" | "chat" | "review";

const SCORE_LABELS: { key: keyof ConversationEvaluation["scores"]; label: string; vi: string }[] = [
  { key: "grammar", label: "Grammar", vi: "Ngữ pháp" },
  { key: "vocabulary", label: "Vocabulary", vi: "Từ vựng" },
  { key: "fluency", label: "Fluency", vi: "Trôi chảy" },
  { key: "task", label: "Task", vi: "Hoàn thành tình huống" },
];

export function ConversationPractice({
  level,
  accent,
  explainIn,
  setExplainIn,
  aiReady,
}: {
  level: CefrLevel;
  accent: Accent;
  explainIn: ExplainLanguage;
  setExplainIn: (e: ExplainLanguage) => void;
  aiReady: boolean;
}) {
  const [phase, setPhase] = useState<Phase>("setup");
  const [scenarioId, setScenarioId] = useState<string>("");
  const [customTopic, setCustomTopic] = useState("");
  const [history, setHistory] = useState<ChatTurn[]>([]);
  const [evaluation, setEvaluation] = useState<ConversationEvaluation | null>(null);
  const [typing, setTyping] = useState(false);
  const [draft, setDraft] = useState("");
  const [hearing, setHearing] = useState(false);
  const recorder = useRecorder(45);
  const reply = useAction();
  const review = useAction();
  const bottom = useRef<HTMLDivElement>(null);

  const scenario = scenarioId === "custom" ? { title: customTopic.trim(), vi: "" } : SCENARIOS.find((s) => s.id === scenarioId);
  const userTurns = history.filter((t) => t.role === "user").length;
  const finished = userTurns >= MAX_TURNS;
  const payload = { level, scenarioId, customTopic: scenarioId === "custom" ? customTopic : null };

  useEffect(() => stopSpeaking, []);
  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [history.length, reply.pending, hearing]);

  async function askPartner(next: ChatTurn[]) {
    const res = await reply.run(() => conversationReplyAction({ ...payload, explainIn, history: next }), { success: false });
    if (res.ok && res.data) {
      const { reply: line, check } = res.data;
      // The coaching check belongs to the learner's line it is about (the last one).
      const withCheck = check && next.length && next[next.length - 1]!.role === "user" ? [...next.slice(0, -1), { ...next[next.length - 1]!, check }] : next;
      setHistory([...withCheck, { role: "ai", text: line }]);
      speakText(line, { accent, rate: 0.95 });
    }
  }

  function start() {
    unlockSpeech(); // lets the replies be read aloud on iPhone
    setHistory([]);
    setEvaluation(null);
    setPhase("chat");
    void askPartner([]);
  }

  function say(text: string, wpm: number | null) {
    const clean = text.trim().slice(0, TURN_MAX_CHARS);
    if (!clean) return;
    stopSpeaking();
    const next = [...history, { role: "user" as const, text: clean, wpm }];
    setHistory(next);
    // After the learner's last turn the partner still answers once, to close the conversation.
    void askPartner(next);
  }

  // A finished recording: speech-to-text, then send it as the learner's turn.
  useEffect(() => {
    if (recorder.state !== "done" || !recorder.blob) return;
    const secs = Math.max(1, recorder.seconds);
    let cancelled = false;
    setHearing(true);
    transcribe(recorder.blob)
      .then((text) => {
        if (cancelled) return;
        const words = text.trim().split(/\s+/).filter(Boolean).length;
        if (!words) return void toast.error("We couldn't hear anything. Speak a little louder, then try again.");
        say(text, Math.round(words / (secs / 60)));
      })
      .catch((e: Error) => toast.error(e.message))
      .finally(() => {
        if (!cancelled) setHearing(false);
        recorder.reset();
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recorder.state, recorder.blob]);

  async function getFeedback() {
    stopSpeaking();
    setPhase("review");
    const res = await review.run(() => evaluateConversationAction({ ...payload, history, explainIn }), { success: false });
    if (res.ok && res.data) setEvaluation(res.data);
    else setPhase("chat");
  }

  // ── Setup ──
  if (phase === "setup") {
    return (
      <section className="space-y-4 rounded-2xl border bg-card p-4 sm:p-6" aria-label="Conversation setup">
        <div>
          <p className="font-semibold">Talk with an AI partner</p>
          <p className="text-sm text-muted-foreground">Pick a situation. The AI plays the other person and you answer out loud. At the end you get a score and feedback on the whole conversation.</p>
        </div>
        <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Situation">
          {SCENARIOS.map((s) => (
            <button
              key={s.id}
              type="button"
              role="radio"
              aria-checked={scenarioId === s.id}
              onClick={() => setScenarioId(s.id)}
              className={cn(
                "cursor-pointer rounded-xl border px-3 py-2.5 text-left transition-colors",
                scenarioId === s.id ? "border-foreground bg-foreground text-background" : "hover:bg-accent",
              )}
            >
              <span className="block text-sm font-medium">{s.title}</span>
              <span className={cn("block text-xs", scenarioId === s.id ? "text-background/70" : "text-muted-foreground")}>{s.vi}</span>
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <Input
            value={customTopic}
            onChange={(e) => {
              setCustomTopic(e.target.value);
              setScenarioId(e.target.value.trim() ? "custom" : "");
            }}
            maxLength={80}
            placeholder="…or your own topic, e.g. talking about football"
            aria-label="Your own topic"
          />
        </div>
        <Button onClick={start} disabled={!aiReady || !scenarioId || (scenarioId === "custom" && !customTopic.trim())} className="w-full sm:w-auto">
          <MessagesSquare /> Start the conversation
        </Button>
      </section>
    );
  }

  // ── Review ──
  if (phase === "review") {
    return (
      <section className="space-y-5 rounded-2xl border bg-card p-4 sm:p-6" aria-label="Conversation feedback">
        <div className="flex items-center justify-between gap-2">
          <p className={LABEL}>Feedback · {scenario?.title}</p>
          <Segmented label="Explanation language" value={explainIn} options={EXPLAIN_OPTIONS} onChange={setExplainIn} />
        </div>
        {!evaluation ? (
          <div className="space-y-3" aria-live="polite">
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Sparkles className="size-4 animate-pulse" /> Reviewing your whole conversation…
            </p>
            <Skeleton className="h-20 w-full rounded-2xl" />
            <Skeleton className="h-40 w-full rounded-2xl" />
          </div>
        ) : (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-5" data-testid="conversation-review">
            <div className="flex items-center gap-4">
              <ScoreRing score={evaluation.overall} size={76} />
              <div className="min-w-0">
                <p className="text-lg font-semibold">Overall {evaluation.overall}/10</p>
                {evaluation.summary && <p className="text-sm text-muted-foreground">{evaluation.summary}</p>}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {SCORE_LABELS.map((s) => (
                <div key={s.key} className="space-y-1.5 rounded-xl border p-3">
                  <div className="flex items-baseline justify-between text-sm">
                    <span className="font-medium">
                      {s.label} <span className="text-xs font-normal text-muted-foreground">{s.vi}</span>
                    </span>
                    <span className="font-semibold tabular-nums">{evaluation.scores[s.key]}/10</span>
                  </div>
                  <Progress value={evaluation.scores[s.key] * 10} className="h-1.5" />
                </div>
              ))}
            </div>

            {(evaluation.strengths.length > 0 || evaluation.improvements.length > 0) && (
              <div className="grid gap-3 sm:grid-cols-2">
                {evaluation.strengths.length > 0 && (
                  <div className="space-y-2 rounded-xl bg-success/8 p-3">
                    <p className={LABEL}>What went well</p>
                    <ul className="space-y-1.5 text-sm">
                      {evaluation.strengths.map((t, i) => (
                        <li key={i} className="flex gap-2">
                          <Check className="mt-0.5 size-4 shrink-0 text-success" /> {t}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {evaluation.improvements.length > 0 && (
                  <div className="space-y-2 rounded-xl bg-warning/10 p-3">
                    <p className={LABEL}>To improve</p>
                    <ul className="space-y-1.5 text-sm">
                      {evaluation.improvements.map((t, i) => (
                        <li key={i} className="flex gap-2">
                          <ArrowUpRight className="mt-0.5 size-4 shrink-0" /> {t}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {evaluation.corrections.length > 0 && (
              <div className="space-y-2">
                <p className={LABEL}>Corrections</p>
                {evaluation.corrections.map((c, i) => (
                  <div key={i} className="rounded-xl bg-muted/60 px-3 py-2 text-sm">
                    <p>
                      <span className="text-destructive line-through decoration-destructive/60">{c.wrong}</span> <span className="text-muted-foreground">→</span>{" "}
                      <span className="font-medium text-success">{c.right}</span>
                    </p>
                    {c.note && <p className="mt-0.5 text-xs text-muted-foreground">{c.note}</p>}
                  </div>
                ))}
              </div>
            )}

            {evaluation.phrases.length > 0 && (
              <div className="space-y-2">
                <p className={LABEL}>Useful phrases</p>
                <ul className="space-y-1.5">
                  {evaluation.phrases.map((p, i) => (
                    <li key={i} className="flex items-start gap-2 rounded-xl border px-3 py-2 text-sm">
                      <button type="button" onClick={() => speakText(p.en, { accent, rate: 0.9 })} aria-label={`Listen to ${p.en}`} className="mt-0.5 cursor-pointer text-muted-foreground hover:text-foreground">
                        <Volume2 className="size-4" />
                      </button>
                      <span>
                        <span className="font-medium">{p.en}</span>
                        {p.vi && <span className="block text-xs text-muted-foreground">{p.vi}</span>}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <details className="rounded-xl border px-3 py-2 text-sm">
              <summary className="cursor-pointer font-medium">Conversation transcript</summary>
              <div className="mt-2 space-y-1.5">
                {history.map((t, i) => (
                  <p key={i}>
                    <span className="font-semibold">{t.role === "ai" ? "AI" : "You"}:</span> {t.text}
                  </p>
                ))}
              </div>
            </details>

            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => setPhase("setup")}>
                New topic
              </Button>
              <Button onClick={start} className="ml-auto">
                <RotateCcw /> Practise again
              </Button>
            </div>
          </motion.div>
        )}
      </section>
    );
  }

  // ── Chat ──
  const busy = reply.pending || hearing;
  return (
    <section className="space-y-4 rounded-2xl border bg-card p-4 sm:p-6" aria-label="Conversation">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate font-semibold">{scenario?.title}</p>
          <p className="text-xs text-muted-foreground">
            Turn {Math.min(userTurns + 1, MAX_TURNS)} / {MAX_TURNS}
          </p>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="ghost" onClick={() => (stopSpeaking(), setPhase("setup"))}>
            Change topic
          </Button>
          <Button size="sm" onClick={getFeedback} disabled={userTurns < MIN_TURNS_TO_GRADE || busy}>
            <ClipboardCheck /> <span className="hidden sm:inline">End &amp; get feedback</span>
            <span className="sm:hidden">Feedback</span>
          </Button>
        </div>
      </div>

      <div className="max-h-[55dvh] space-y-3 overflow-y-auto overscroll-contain rounded-xl bg-muted/30 p-3 sm:p-4" data-testid="conversation-log">
        {history.map((t, i) =>
          t.role === "ai" ? (
            <motion.div key={i} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="flex max-w-[85%] items-end gap-2">
              <div className="rounded-2xl rounded-bl-md border bg-card px-3.5 py-2.5 text-[15px] leading-snug shadow-soft" data-testid="ai-line">
                {t.text}
              </div>
              <button type="button" onClick={() => speakText(t.text, { accent, rate: 0.95 })} aria-label="Listen again" className="mb-1 shrink-0 cursor-pointer text-muted-foreground hover:text-foreground">
                <Volume2 className="size-4" />
              </button>
            </motion.div>
          ) : (
            <motion.div key={i} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="ml-auto flex max-w-[85%] flex-col items-end gap-0.5">
              <div className="rounded-2xl rounded-br-md bg-foreground px-3.5 py-2.5 text-[15px] leading-snug text-background" data-testid="user-line">
                {t.text}
              </div>
              {t.wpm ? <span className="text-[10px] text-muted-foreground">{t.wpm} words/min</span> : null}
              {t.check && !t.check.ok && (
                <div className="mt-1 max-w-full rounded-xl border border-warning/40 bg-warning/10 px-3 py-2 text-left text-[13px] leading-snug" data-testid="turn-tip">
                  {t.check.note && (
                    <p className="flex gap-1.5">
                      <Lightbulb className="mt-0.5 size-3.5 shrink-0" /> {t.check.note}
                    </p>
                  )}
                  {t.check.better && (
                    <p className="mt-1 flex items-start gap-1.5">
                      <span className="shrink-0 text-muted-foreground">Try:</span>
                      <span className="font-medium">{t.check.better}</span>
                      <button type="button" onClick={() => speakText(t.check!.better, { accent, rate: 0.9 })} aria-label="Listen to the suggestion" className="mt-0.5 shrink-0 cursor-pointer text-muted-foreground hover:text-foreground">
                        <Volume2 className="size-3.5" />
                      </button>
                    </p>
                  )}
                </div>
              )}
            </motion.div>
          ),
        )}
        {busy && (
          <div className={cn("flex", hearing && "justify-end")} aria-live="polite">
            <div className="inline-flex items-center gap-1 rounded-2xl border bg-card px-3.5 py-3">
              {[0, 1, 2].map((d) => (
                <span key={d} className="size-1.5 animate-bounce rounded-full bg-muted-foreground" style={{ animationDelay: `${d * 0.15}s` }} />
              ))}
            </div>
          </div>
        )}
        <div ref={bottom} />
      </div>

      {finished ? (
        <div className="flex flex-col items-center gap-2 text-center">
          <p className="text-sm text-muted-foreground">That&apos;s the end of the conversation.</p>
          <Button onClick={getFeedback} disabled={busy}>
            <ClipboardCheck /> Get feedback
          </Button>
        </div>
      ) : typing ? (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            say(draft, null);
            setDraft("");
          }}
        >
          <Input value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={TURN_MAX_CHARS} placeholder="Type your answer…" aria-label="Your answer" autoFocus disabled={busy} />
          <Button type="submit" size="icon" aria-label="Send" disabled={!draft.trim() || busy}>
            <Send />
          </Button>
          <Button type="button" size="icon" variant="outline" aria-label="Speak instead" onClick={() => setTyping(false)}>
            <Mic />
          </Button>
        </form>
      ) : (
        <div className="space-y-2">
          <RecordControl recorder={recorder} disabled={!aiReady || reply.pending || history.length === 0} max={45} busy={hearing} />
          <div className="text-center">
            <button type="button" onClick={() => setTyping(true)} className="inline-flex cursor-pointer items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
              <Keyboard className="size-3.5" /> Type instead
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
