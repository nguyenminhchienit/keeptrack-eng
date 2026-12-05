"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { BookOpenText, Check, Plus, RefreshCw, Sparkles, Square, Volume2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, Skeleton } from "@/components/ui/misc";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/primitives";
import { AiNotReady } from "@/components/vocabulary/generate-dialog";
import { useAction } from "@/hooks/use-action";
import { cn } from "@/lib/utils";
import { speakText, stopSpeaking, type Accent } from "@/lib/speech";
import { TOPIC_SUGGESTIONS, difficultyFor, type CefrLevel } from "@/features/vocabulary/ai";
import type { GlossaryWord, ReadingPassage } from "@/features/skills/ai";
import { generateReadingAction } from "@/features/skills/actions";
import { createVocabularyAction } from "@/features/vocabulary/actions";
import { ACCENT_OPTIONS, EXPLAIN_OPTIONS, LevelSelect, Segmented, usePracticePrefs } from "./shared";

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function ReadingView({ defaultLevel, aiReady }: { defaultLevel: CefrLevel; aiReady: boolean }) {
  const prefs = usePracticePrefs(defaultLevel);
  const [topic, setTopic] = useState("");
  const [passage, setPassage] = useState<ReadingPassage | null>(null);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [checked, setChecked] = useState(false);
  const [reading, setReading] = useState(false);
  const gen = useAction();
  useEffect(() => stopSpeaking, []);

  async function getText() {
    stopSpeaking();
    setReading(false);
    const res = await gen.run(() => generateReadingAction({ level: prefs.level, topic: topic || null, explainIn: prefs.explainIn }), { success: false });
    if (res.ok && res.data) {
      setPassage(res.data);
      setAnswers({});
      setChecked(false);
    }
  }

  function toggleRead() {
    if (!passage) return;
    if (reading) {
      stopSpeaking();
      setReading(false);
      return;
    }
    setReading(true);
    speakText(`${passage.title}. ${passage.paragraphs.join(" ")}`, { accent: prefs.accent, rate: 0.95, onEnd: () => setReading(false) });
  }

  const score = passage ? passage.questions.filter((q, i) => answers[i] === q.answer).length : 0;

  return (
    <div className="space-y-5">
      {!aiReady && <AiNotReady />}
      <section className="space-y-3 rounded-2xl border bg-card p-4" aria-label="Reading settings">
        <div className="flex flex-wrap items-center gap-2">
          <LevelSelect value={prefs.level} onChange={prefs.setLevel} />
          <Segmented label="Explanation language" value={prefs.explainIn} options={EXPLAIN_OPTIONS} onChange={prefs.setExplainIn} />
          <Segmented label="Accent" value={prefs.accent} options={ACCENT_OPTIONS} onChange={prefs.setAccent} />
        </div>
        <Field label="Topic (optional)" htmlFor="reading-topic">
          <Input id="reading-topic" value={topic} onChange={(e) => setTopic(e.target.value)} maxLength={80} placeholder="Any topic" />
        </Field>
        <div className={cn("flex-wrap gap-1.5", passage ? "hidden sm:flex" : "flex")}>
          {TOPIC_SUGGESTIONS.slice(0, 8).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTopic(topic === t ? "" : t)}
              className={cn("cursor-pointer rounded-full border px-2.5 py-1 text-xs transition-colors", topic === t ? "border-foreground bg-foreground text-background" : "text-muted-foreground hover:text-foreground")}
            >
              {t}
            </button>
          ))}
        </div>
        <Button onClick={getText} loading={gen.pending} disabled={!aiReady} className="w-full sm:w-auto">
          {passage ? <RefreshCw /> : <Sparkles />} {passage ? "New text" : "Get a text"}
        </Button>
      </section>

      {gen.pending && (
        <div className="space-y-3 rounded-2xl border bg-card p-5" aria-live="polite">
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Sparkles className="size-4 animate-pulse" /> Writing a {prefs.level} text for you…
          </p>
          <Skeleton className="h-6 w-1/2" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      )}

      {!passage && !gen.pending && (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed px-6 py-10 text-center">
          <BookOpenText className="size-6 text-muted-foreground" />
          <p className="font-medium">Read a short text at your level</p>
          <p className="max-w-sm text-sm text-muted-foreground">The AI writes an original text, highlights useful words (tap them for the meaning) and asks 5 questions to check you understood.</p>
        </div>
      )}

      {passage && !gen.pending && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-5">
          <article className="space-y-4 rounded-2xl border bg-card p-5 sm:p-7" data-testid="reading-passage">
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">{passage.title}</h2>
              <Button size="sm" variant="outline" onClick={toggleRead} className="shrink-0">
                {reading ? <Square /> : <Volume2 />} <span className="hidden sm:inline">{reading ? "Stop" : "Listen"}</span>
              </Button>
            </div>
            {passage.paragraphs.map((p, i) => (
              <Paragraph key={i} text={p} glossary={passage.glossary} accent={prefs.accent} level={prefs.level} />
            ))}
            {passage.glossary.length > 0 && <p className="text-xs text-muted-foreground">Tap an underlined word for its meaning and to save it to your vocabulary.</p>}
          </article>

          <section className="space-y-4 rounded-2xl border bg-card p-5 sm:p-6" aria-label="Questions">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold">Check your understanding</h3>
              {checked && (
                <span className="text-sm font-semibold tabular-nums" data-testid="reading-score">
                  {score} / {passage.questions.length}
                </span>
              )}
            </div>
            <ol className="space-y-5">
              {passage.questions.map((q, qi) => (
                <li key={qi} className="space-y-2">
                  <p className="text-sm font-medium">
                    {qi + 1}. {q.question}
                  </p>
                  <div className="grid gap-1.5 sm:grid-cols-2" role="radiogroup" aria-label={`Question ${qi + 1}`}>
                    {q.options.map((o, oi) => {
                      const picked = answers[qi] === oi;
                      const right = checked && oi === q.answer;
                      const wrong = checked && picked && oi !== q.answer;
                      return (
                        <button
                          key={oi}
                          type="button"
                          role="radio"
                          aria-checked={picked}
                          disabled={checked}
                          onClick={() => setAnswers((a) => ({ ...a, [qi]: oi }))}
                          className={cn(
                            "flex cursor-pointer items-start gap-2 rounded-xl border px-3 py-2 text-left text-sm transition-colors disabled:cursor-default",
                            picked && !checked && "border-foreground bg-foreground/[0.04]",
                            right && "border-success bg-success/10",
                            wrong && "border-destructive bg-destructive/10",
                            !picked && !right && !checked && "hover:bg-accent",
                          )}
                        >
                          <span className="mt-px font-semibold text-muted-foreground">{String.fromCharCode(65 + oi)}</span>
                          <span className="flex-1">{o}</span>
                          {right && <Check className="size-4 shrink-0 text-success" />}
                          {wrong && <X className="size-4 shrink-0 text-destructive" />}
                        </button>
                      );
                    })}
                  </div>
                  {checked && q.explanation && <p className="text-xs text-muted-foreground">{q.explanation}</p>}
                </li>
              ))}
            </ol>
            {!checked ? (
              <Button onClick={() => setChecked(true)} disabled={Object.keys(answers).length < passage.questions.length}>
                Check answers
              </Button>
            ) : (
              <Button onClick={getText} loading={gen.pending} disabled={!aiReady}>
                <RefreshCw /> New text
              </Button>
            )}
          </section>
        </motion.div>
      )}
    </div>
  );
}

/** A paragraph with its glossary words as tappable, underlined buttons. */
function Paragraph({ text, glossary, accent, level }: { text: string; glossary: GlossaryWord[]; accent: Accent; level: CefrLevel }) {
  const parts = useMemo(() => {
    if (!glossary.length) return [text];
    const words = [...glossary].sort((a, b) => b.word.length - a.word.length).map((g) => escape(g.word));
    return text.split(new RegExp(`\\b(${words.join("|")})\\b`, "i"));
  }, [text, glossary]);
  return (
    <p className="text-[17px] leading-8">
      {parts.map((part, i) => {
        const g = i % 2 === 1 ? glossary.find((x) => x.word.toLowerCase() === part.toLowerCase()) : undefined;
        return g ? <GlossaryTerm key={i} text={part} word={g} accent={accent} level={level} /> : <Fragment key={i}>{part}</Fragment>;
      })}
    </p>
  );
}

function GlossaryTerm({ text, word, accent, level }: { text: string; word: GlossaryWord; accent: Accent; level: CefrLevel }) {
  const save = useAction();
  const [saved, setSaved] = useState(false);
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" className="cursor-pointer rounded-sm font-medium underline decoration-primary/50 decoration-2 underline-offset-4 hover:bg-primary/10">
          {text}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-72 space-y-2 p-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="font-semibold">{word.word}</p>
            <p className="text-xs text-muted-foreground">
              {[word.pronunciation, word.partOfSpeech].filter(Boolean).join(" · ")}
            </p>
          </div>
          <Button size="icon-sm" variant="ghost" aria-label={`Listen to ${word.word}`} onClick={() => speakText(word.word, { accent, rate: 0.85 })}>
            <Volume2 />
          </Button>
        </div>
        <p className="text-sm">{word.vi}</p>
        {word.definition && <p className="text-xs text-muted-foreground">{word.definition}</p>}
        <Button
          size="sm"
          variant={saved ? "outline" : "default"}
          className="w-full"
          disabled={saved}
          loading={save.pending}
          onClick={() =>
            void save.run(
              () =>
                createVocabularyAction({
                  word: word.word,
                  pronunciation: word.pronunciation || null,
                  partOfSpeech: word.partOfSpeech || null,
                  definition: word.definition || null,
                  vietnameseMeaning: word.vi,
                  difficulty: difficultyFor(level),
                  tags: "reading",
                }),
              { onSuccess: () => setSaved(true) },
            )
          }
        >
          {saved ? <Check /> : <Plus />} {saved ? "In your vocabulary" : "Add to vocabulary"}
        </Button>
      </PopoverContent>
    </Popover>
  );
}
