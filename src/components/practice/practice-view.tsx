"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { motion } from "framer-motion";
import { ArrowRight, Eye, Languages, Lightbulb, PencilLine, RefreshCw, RotateCcw, Shuffle, SkipForward, Sparkles, Trash2, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Badge, Field, NativeSelect, Skeleton } from "@/components/ui/misc";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/primitives";
import { AiNotReady } from "@/components/vocabulary/generate-dialog";
import { useAction } from "@/hooks/use-action";
import { cn } from "@/lib/utils";
import { CEFR_LABELS, CEFR_LEVELS, TOPIC_SUGGESTIONS, type CefrLevel } from "@/features/vocabulary/ai";
import { SENTENCE_MAX, STRUCTURES_MAX, STRUCTURES_MIN, scoreTone, type ExplainLanguage, type PracticeGrade, type TranslationItem } from "@/features/practice/ai";
import { structuresFor, type GrammarStructure } from "@/features/practice/structures";
import {
  checkGrammarSentenceAction,
  checkTranslationAction,
  deleteStructureAction,
  generateStructuresAction,
  generateTranslationSetAction,
} from "@/features/practice/actions";
import { ResultCard, ScoreRing, SpeakButton } from "./result-card";

const CUSTOM = "__custom";
const LEVEL_KEY = "kt-practice-level";
const EXPLAIN_KEY = "kt-practice-explain";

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

const DOT = {
  good: "bg-success",
  ok: "bg-warning",
  bad: "bg-destructive",
} as const;

/** Ctrl / ⌘ + Enter submits the surrounding form. */
function submitOnModEnter(e: React.KeyboardEvent<HTMLTextAreaElement>) {
  if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
    e.preventDefault();
    e.currentTarget.form?.requestSubmit();
  }
}

export function PracticeView({ defaultLevel, aiReady, saved }: { defaultLevel: CefrLevel; aiReady: boolean; saved: GrammarStructure[] }) {
  const [level, setLevel] = useState<CefrLevel>(defaultLevel);
  // The learner's AI-generated structures (all levels); new ones are added here right away.
  const [extra, setExtra] = useState<GrammarStructure[]>(saved);
  const extraForLevel = useMemo(() => extra.filter((s) => s.level === level), [extra, level]);
  const [explainIn, setExplainIn] = useState<ExplainLanguage>("vi");

  useEffect(() => {
    const l = readPref(LEVEL_KEY);
    if (l && (CEFR_LEVELS as readonly string[]).includes(l)) setLevel(l as CefrLevel);
    if (readPref(EXPLAIN_KEY) === "en") setExplainIn("en");
  }, []);

  return (
    <div className="space-y-5">
      {!aiReady && <AiNotReady />}
      <Tabs defaultValue="grammar">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <TabsList className="shrink-0">
            <TabsTrigger value="grammar">
              <PencilLine /> Grammar patterns
            </TabsTrigger>
            <TabsTrigger value="translate">
              <Languages /> <span className="sm:hidden">Translate</span>
              <span className="hidden sm:inline">Vietnamese → English</span>
            </TabsTrigger>
          </TabsList>
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <div className="min-w-0 flex-1 sm:w-56 sm:flex-none">
              <NativeSelect
                id="practice-level"
                aria-label="Practice level"
                value={level}
                onChange={(e) => {
                  setLevel(e.target.value as CefrLevel);
                  writePref(LEVEL_KEY, e.target.value);
                }}
              >
                {CEFR_LEVELS.map((l) => (
                  <option key={l} value={l}>
                    {CEFR_LABELS[l]}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div role="radiogroup" aria-label="Explanation language" className="inline-flex h-10 shrink-0 items-center rounded-xl border p-1 text-xs">
              {(["vi", "en"] as const).map((l) => (
                <button
                  key={l}
                  type="button"
                  role="radio"
                  aria-checked={explainIn === l}
                  title={l === "vi" ? "Explain in Vietnamese" : "Explain in English"}
                  onClick={() => {
                    setExplainIn(l);
                    writePref(EXPLAIN_KEY, l);
                  }}
                  className={cn(
                    "h-full cursor-pointer rounded-lg px-2.5 font-medium transition-colors",
                    explainIn === l ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {l === "vi" ? "Giải thích: VI" : "EN"}
                </button>
              ))}
            </div>
          </div>
        </div>
        <TabsContent value="grammar">
          <GrammarPanel
            key={level}
            level={level}
            explainIn={explainIn}
            aiReady={aiReady}
            extra={extraForLevel}
            onAdd={(items) => setExtra((e) => [...e, ...items])}
            onRemove={(id) => setExtra((e) => e.filter((s) => s.id !== id))}
          />
        </TabsContent>
        <TabsContent value="translate">
          <TranslatePanel key={level} level={level} explainIn={explainIn} aiReady={aiReady} extra={extraForLevel} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

// ── Grammar patterns ─────────────────────────────────────────

interface Attempt {
  structureId: string;
  structure: string;
  sentence: string;
  grade: PracticeGrade;
}

function GrammarPanel({
  level,
  explainIn,
  aiReady,
  extra,
  onAdd,
  onRemove,
}: {
  level: CefrLevel;
  explainIn: ExplainLanguage;
  aiReady: boolean;
  extra: GrammarStructure[];
  onAdd: (items: GrammarStructure[]) => void;
  onRemove: (id: string) => void;
}) {
  const list = useMemo(() => [...structuresFor(level), ...extra], [level, extra]);
  const [moreOpen, setMoreOpen] = useState(false);
  const [moreCount, setMoreCount] = useState(5);
  const [moreFocus, setMoreFocus] = useState("");
  const more = useAction();
  const remove = useAction();
  const [selectedId, setSelectedId] = useState(list[0]!.id);
  const [custom, setCustom] = useState("");
  const [text, setText] = useState("");
  const [result, setResult] = useState<{
    grade: PracticeGrade;
    original: string;
  } | null>(null);
  const [history, setHistory] = useState<Attempt[]>([]);
  const check = useAction();

  // Keep the chosen structure visible in the (scrollable) list.
  useEffect(() => {
    document.getElementById(`st-${selectedId}`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [selectedId]);

  const selected: GrammarStructure | null = list.find((s) => s.id === selectedId) ?? null;
  const best = useMemo(() => {
    const m = new Map<string, number>();
    for (const a of history) m.set(a.structureId, Math.max(m.get(a.structureId) ?? 0, a.grade.score));
    return m;
  }, [history]);
  const avg = history.length ? history.reduce((s, a) => s + a.grade.score, 0) / history.length : 0;

  const choose = (id: string) => {
    setSelectedId(id);
    setResult(null);
    setText("");
  };
  const random = () => {
    const others = list.filter((s) => s.id !== selectedId);
    choose(others[Math.floor(Math.random() * others.length)]!.id);
  };

  const submit = () => {
    const sentence = text.trim();
    if (sentence.length < 3) return;
    const structureName = selected?.name ?? custom.trim();
    void check.run(
      () =>
        checkGrammarSentenceAction({
          level,
          structureId: selected?.id ?? null,
          customStructure: selected ? null : custom,
          sentence,
          explainIn,
        }),
      {
        success: false,
        onSuccess: (grade) => {
          if (!grade) return;
          setResult({ grade, original: sentence });
          setHistory((h) =>
            [
              {
                structureId: selectedId,
                structure: structureName,
                sentence,
                grade,
              },
              ...h,
            ].slice(0, 30),
          );
        },
      },
    );
  };

  const generateMore = () => {
    void more.run(() => generateStructuresAction({ level, count: moreCount, focus: moreFocus.trim() || null }), {
      success: false,
      onSuccess: (items) => {
        if (!items?.length) return;
        onAdd(items);
        setMoreOpen(false);
        setMoreFocus("");
        choose(items[0]!.id);
        toast.success(`Added ${items.length} ${level} structure${items.length === 1 ? "" : "s"}`);
      },
    });
  };

  const removeSelected = () => {
    if (!selected?.custom) return;
    const id = selected.id;
    void remove.run(() => deleteStructureAction(id), {
      onSuccess: () => {
        onRemove(id);
        choose(list.find((s) => s.id !== id)!.id);
      },
    });
  };

  const canCheck = aiReady && text.trim().length >= 3 && (selected || custom.trim().length >= 3);

  return (
    <div className="grid gap-5 lg:grid-cols-[19rem_minmax(0,1fr)]">
      {/* Structure list */}
      <section aria-label="Structures" className="rounded-2xl border bg-card p-2">
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 px-2 pb-2 pt-1">
          <p className="whitespace-nowrap text-xs font-medium text-muted-foreground">
            {list.length} structures · <span className="text-foreground">{level}</span>
          </p>
          <div className="flex items-center whitespace-nowrap">
            <button
              type="button"
              onClick={random}
              className="inline-flex cursor-pointer items-center gap-1 rounded-full px-2 py-1 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <Shuffle className="size-3" /> Random
            </button>
            <button
              type="button"
              onClick={() => setMoreOpen((o) => !o)}
              aria-expanded={moreOpen}
              className={cn(
                "inline-flex cursor-pointer items-center gap-1 rounded-full px-2 py-1 text-xs transition-colors",
                moreOpen ? "bg-foreground text-background" : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              <Wand2 className="size-3" /> More with AI
            </button>
          </div>
        </div>
        {moreOpen && (
          <motion.form
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.15 }}
            aria-label="Generate more structures"
            className="mx-1 mb-2 space-y-3 rounded-xl border bg-muted/40 p-3"
            onSubmit={(e) => {
              e.preventDefault();
              generateMore();
            }}
          >
            <Field label={`How many: ${moreCount}`} htmlFor="st-count">
              <div className="flex h-8 items-center gap-3">
                <span className="text-xs tabular-nums text-muted-foreground">{STRUCTURES_MIN}</span>
                <input
                  id="st-count"
                  type="range"
                  min={STRUCTURES_MIN}
                  max={STRUCTURES_MAX}
                  step={1}
                  value={moreCount}
                  onChange={(e) => setMoreCount(Number(e.target.value))}
                  className="h-1.5 flex-1 cursor-pointer accent-[var(--primary)]"
                />
                <span className="text-xs tabular-nums text-muted-foreground">{STRUCTURES_MAX}</span>
              </div>
            </Field>
            <Field label="Focus (optional)" htmlFor="st-focus">
              <Input id="st-focus" value={moreFocus} onChange={(e) => setMoreFocus(e.target.value)} maxLength={80} placeholder="e.g. questions, linking words" />
            </Field>
            <p className="text-[11px] text-muted-foreground">New {level} structures, different from the ones above. They are saved to your list.</p>
            <div className="flex gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={() => setMoreOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" loading={more.pending} disabled={!aiReady} className="flex-1">
                <Sparkles /> Generate {moreCount}
              </Button>
            </div>
          </motion.form>
        )}
        <ul className="max-h-72 space-y-0.5 overflow-y-auto overscroll-contain lg:max-h-[calc(100vh-15rem)]">
          {list.map((s) => {
            const b = best.get(s.id);
            const active = s.id === selectedId;
            return (
              <li key={s.id} id={`st-${s.id}`}>
                <button
                  type="button"
                  onClick={() => choose(s.id)}
                  aria-pressed={active}
                  className={cn(
                    "flex w-full cursor-pointer items-start gap-2 rounded-xl px-2.5 py-2 text-left transition-colors",
                    active ? "bg-foreground text-background" : "hover:bg-muted",
                  )}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium leading-snug">
                      {s.name}
                      {s.custom && <Sparkles aria-label="Generated with AI" className={cn("ml-1 inline size-3", active ? "text-background/70" : "text-violet")} />}
                    </span>
                    <span className={cn("mt-0.5 line-clamp-1 font-mono text-[11px]", active ? "text-background/70" : "text-muted-foreground")}>
                      {s.formula}
                    </span>
                  </span>
                  {b !== undefined && (
                    <span
                      className={cn("mt-1 inline-flex items-center gap-1 text-[11px] tabular-nums", active ? "text-background/80" : "text-muted-foreground")}
                    >
                      <span className={cn("size-1.5 rounded-full", DOT[scoreTone(b)])} />
                      {b}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
          <li>
            <button
              type="button"
              onClick={() => choose(CUSTOM)}
              aria-pressed={selectedId === CUSTOM}
              className={cn(
                "flex w-full cursor-pointer items-center gap-2 rounded-xl border border-dashed px-2.5 py-2 text-left text-sm transition-colors",
                selectedId === CUSTOM ? "border-foreground bg-foreground text-background" : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              <PencilLine className="size-3.5" /> My own pattern
            </button>
          </li>
        </ul>
      </section>

      {/* Practice area */}
      <div className="min-w-0 space-y-4">
        <motion.section
          key={selectedId}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18 }}
          className="space-y-3 rounded-2xl border bg-card p-4 sm:p-5"
        >
          {selected ? (
            <>
              <div className="flex items-start justify-between gap-3">
                <h2 className="text-lg font-semibold tracking-tight">{selected.name}</h2>
                <div className="flex shrink-0 items-center gap-1">
                  {selected.custom && (
                    <>
                      <Badge variant="violet">
                        <Sparkles /> AI
                      </Badge>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-7"
                        onClick={removeSelected}
                        loading={remove.pending}
                        aria-label={`Remove ${selected.name}`}
                      >
                        <Trash2 />
                      </Button>
                    </>
                  )}
                  <Badge variant="outline">{selected.level}</Badge>
                </div>
              </div>
              <p className="rounded-xl bg-muted px-3 py-2.5 font-mono text-[13px] leading-relaxed" data-testid="structure-formula">
                {selected.formula}
              </p>
              <p className="flex items-start gap-1 text-sm">
                <span className="min-w-0 flex-1">
                  <span className="text-muted-foreground">e.g. </span>
                  <span className="italic">{selected.example}</span>
                </span>
                <SpeakButton text={selected.example} className="-mt-1" />
              </p>
              <p className="text-sm text-muted-foreground">{selected.vi}</p>
            </>
          ) : (
            <>
              <h2 className="text-lg font-semibold tracking-tight">My own pattern</h2>
              <Field label="Pattern or formula" htmlFor="practice-custom">
                <Input
                  id="practice-custom"
                  value={custom}
                  onChange={(e) => setCustom(e.target.value)}
                  maxLength={160}
                  placeholder="e.g. It takes + O + time + to V"
                />
              </Field>
              <p className="text-xs text-muted-foreground">Type any structure from your book or class. The AI grades your sentence at {CEFR_LABELS[level]}.</p>
            </>
          )}
        </motion.section>

        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <Field label="Your sentence" htmlFor="practice-sentence">
            <Textarea
              id="practice-sentence"
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={submitOnModEnter}
              maxLength={SENTENCE_MAX}
              placeholder={selected ? `Write your own sentence with “${selected.name}”…` : "Write a sentence with your pattern…"}
              className="min-h-24 text-[15px]"
            />
          </Field>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="hidden text-xs text-muted-foreground sm:block">Ctrl + Enter to check</p>
            <div className="flex w-full flex-wrap gap-2 sm:w-auto">
              {result && (
                <Button
                  type="button"
                  variant="outline"
                  className="flex-1 sm:flex-none"
                  onClick={() => {
                    setText("");
                    setResult(null);
                  }}
                >
                  <RotateCcw /> New sentence
                </Button>
              )}
              <Button type="submit" loading={check.pending} disabled={!canCheck} className="flex-1 sm:flex-none">
                <Sparkles /> Check grammar
              </Button>
            </div>
          </div>
        </form>

        {check.pending && <GradingSkeleton />}
        {!check.pending && result && <ResultCard grade={result.grade} original={result.original} />}

        {history.length > 0 && (
          <section aria-label="This session" className="space-y-2 pt-2">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span className="font-medium uppercase tracking-wide">This session</span>
              <span>
                {history.length} sentence{history.length === 1 ? "" : "s"} · avg{" "}
                <span className="font-semibold text-foreground tabular-nums">{avg.toFixed(1)}</span>
                /10
              </span>
            </div>
            <ul className="divide-y rounded-2xl border bg-card">
              {history.slice(0, 8).map((a, i) => (
                <li key={i} className="flex items-center gap-3 px-3 py-2 text-sm">
                  <span
                    className={cn(
                      "inline-flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums text-background",
                      DOT[scoreTone(a.grade.score)],
                    )}
                  >
                    {a.grade.score}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{a.sentence}</span>
                    <span className="block truncate text-xs text-muted-foreground">{a.structure}</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}

function GradingSkeleton() {
  return (
    <div className="space-y-3 rounded-2xl border bg-card p-4 sm:p-5">
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Sparkles className="size-4 animate-pulse" /> Checking your sentence…
      </p>
      <div className="flex items-center gap-4">
        <Skeleton className="size-16 rounded-full" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-3 w-48" />
        </div>
      </div>
      <Skeleton className="h-3 w-3/4" />
      <Skeleton className="h-3 w-1/2" />
    </div>
  );
}

// ── Vietnamese → English ─────────────────────────────────────

interface Answer {
  answer: string;
  grade: PracticeGrade | null; // null = skipped
}

function TranslatePanel({ level, explainIn, aiReady, extra }: { level: CefrLevel; explainIn: ExplainLanguage; aiReady: boolean; extra: GrammarStructure[] }) {
  const structures = useMemo(() => [...structuresFor(level), ...extra], [level, extra]);
  const [topic, setTopic] = useState("");
  const [focusId, setFocusId] = useState("");
  const [items, setItems] = useState<TranslationItem[] | null>(null);
  // Sentences this learner already got at this level (kept in the browser) so new sets don't repeat them.
  const seenKey = `kt-practice-seen-${level}`;
  const [seen, setSeen] = useState<string[]>([]);
  useEffect(() => {
    try {
      const v = JSON.parse(readPref(seenKey) ?? "[]");
      if (Array.isArray(v)) setSeen(v.filter((x): x is string => typeof x === "string").slice(-60));
    } catch {}
  }, [seenKey]);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<number, Answer>>({});
  const [text, setText] = useState("");
  const [showHint, setShowHint] = useState(false);
  const gen = useAction();
  const check = useAction();

  const current = items?.[index];
  const done = !!items && index >= items.length;
  const graded = answers[index]?.grade ?? null;

  const newSet = () => {
    void gen.run(
      () =>
        generateTranslationSetAction({
          level,
          topic: topic.trim() || null,
          structureId: focusId || null,
          avoid: seen.slice(-60),
        }),
      {
        success: false,
        onSuccess: (list) => {
          if (!list) return;
          setItems(list);
          const next = [...seen, ...list.map((x) => x.vi)].slice(-60);
          setSeen(next);
          writePref(seenKey, JSON.stringify(next));
          setIndex(0);
          setAnswers({});
          setText("");
          setShowHint(false);
        },
      },
    );
  };

  const go = (next: number) => {
    setIndex(next);
    setText(answers[next]?.answer ?? "");
    setShowHint(false);
  };

  const submit = () => {
    if (!current) return;
    const answer = text.trim();
    if (answer.length < 3) return;
    void check.run(
      () =>
        checkTranslationAction({
          level,
          vi: current.vi,
          reference: current.en,
          answer,
          explainIn,
        }),
      {
        success: false,
        onSuccess: (grade) => grade && setAnswers((a) => ({ ...a, [index]: { answer, grade } })),
      },
    );
  };

  const scored = Object.values(answers).filter((a) => a.grade);
  const avg = scored.length ? scored.reduce((s, a) => s + a.grade!.score, 0) / scored.length : 0;

  return (
    <div className="space-y-4">
      {/* Settings */}
      <section aria-label="Sentence settings" className="space-y-3 rounded-2xl border bg-card p-4">
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,16rem)]">
          <Field label="Topic (optional)" htmlFor="tr-topic">
            <Input id="tr-topic" value={topic} onChange={(e) => setTopic(e.target.value)} maxLength={80} placeholder="Any topic" />
          </Field>
          <Field label="Grammar focus" htmlFor="tr-focus">
            <NativeSelect id="tr-focus" value={focusId} onChange={(e) => setFocusId(e.target.value)}>
              <option value="">Mixed grammar ({level})</option>
              {structures.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </NativeSelect>
          </Field>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-wrap gap-1.5">
            {TOPIC_SUGGESTIONS.slice(0, 8).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTopic(topic === t ? "" : t)}
                className={cn(
                  "cursor-pointer rounded-full border px-2.5 py-1 text-xs transition-colors hover:border-foreground/30",
                  topic === t ? "border-foreground bg-foreground text-background" : "text-muted-foreground",
                )}
              >
                {t}
              </button>
            ))}
          </div>
          <Button type="button" onClick={newSet} loading={gen.pending} disabled={!aiReady} className="w-full sm:w-auto">
            {items ? <RefreshCw /> : <Sparkles />} {items ? "New sentences" : "Get sentences"}
          </Button>
        </div>
      </section>

      {gen.pending ? (
        <div className="space-y-3 rounded-2xl border bg-card p-5">
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Sparkles className="size-4 animate-pulse" /> Writing sentences at {CEFR_LABELS[level]}…
          </p>
          <Skeleton className="h-6 w-3/4" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : !items ? (
        <div className="flex flex-col items-center rounded-2xl border border-dashed px-6 py-12 text-center">
          <span className="mb-3 inline-flex size-11 items-center justify-center rounded-2xl bg-muted">
            <Languages className="size-5" />
          </span>
          <p className="font-medium">Translate Vietnamese into English</p>
          <p className="mt-1 max-w-md text-sm text-muted-foreground">
            The AI writes 5 Vietnamese sentences at {CEFR_LABELS[level]}. Translate each one and get a score, the corrections and a short explanation.
          </p>
        </div>
      ) : done ? (
        <Summary items={items} answers={answers} avg={avg} onReview={go} onNew={newSet} pending={gen.pending} />
      ) : (
        current && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs font-medium text-muted-foreground">
                Sentence <span className="text-foreground">{index + 1}</span> of {items.length}
              </p>
              <div className="flex gap-1.5" aria-hidden>
                {items.map((_, i) => {
                  const g = answers[i]?.grade;
                  return (
                    <button
                      key={i}
                      type="button"
                      tabIndex={-1}
                      onClick={() => go(i)}
                      className={cn(
                        "h-1.5 cursor-pointer rounded-full transition-all",
                        i === index ? "w-6 bg-foreground" : "w-3",
                        i !== index && (g ? DOT[scoreTone(g.score)] : answers[i] ? "bg-muted-foreground/40" : "bg-muted"),
                      )}
                    />
                  );
                })}
              </div>
            </div>

            <motion.section
              key={index}
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.2 }}
              className="space-y-3 rounded-2xl border bg-card p-4 sm:p-5"
            >
              <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Tiếng Việt</p>
              <p className="text-lg font-medium leading-snug sm:text-xl" data-testid="vi-sentence">
                {current.vi}
              </p>
              {current.hint &&
                (showHint ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Lightbulb className="size-3.5 text-warning" />
                    {current.hint.split(",").map((h) => (
                      <Badge key={h} variant="secondary">
                        {h.trim()}
                      </Badge>
                    ))}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowHint(true)}
                    className="inline-flex cursor-pointer items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
                  >
                    <Eye className="size-3.5" /> Show hint
                  </button>
                ))}
            </motion.section>

            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                submit();
              }}
            >
              <Field label="Your English translation" htmlFor="tr-answer">
                <Textarea
                  id="tr-answer"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  onKeyDown={submitOnModEnter}
                  maxLength={SENTENCE_MAX}
                  readOnly={!!graded}
                  placeholder="Type the sentence in English…"
                  className="min-h-20 text-[15px]"
                />
              </Field>
              <div className="flex flex-wrap justify-end gap-2">
                {graded ? (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setAnswers((a) => {
                          const n = { ...a };
                          delete n[index];
                          return n;
                        });
                      }}
                    >
                      <RotateCcw /> Try again
                    </Button>
                    <Button type="button" onClick={() => go(index + 1)} className="flex-1 sm:flex-none">
                      {index + 1 < items.length ? "Next sentence" : "See results"} <ArrowRight />
                    </Button>
                  </>
                ) : (
                  <>
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => {
                        setAnswers((a) => ({
                          ...a,
                          [index]: { answer: text.trim(), grade: null },
                        }));
                        go(index + 1);
                      }}
                    >
                      <SkipForward /> Skip
                    </Button>
                    <Button type="submit" loading={check.pending} disabled={!aiReady || text.trim().length < 3} className="flex-1 sm:flex-none">
                      <Sparkles /> Check translation
                    </Button>
                  </>
                )}
              </div>
            </form>

            {check.pending && <GradingSkeleton />}
            {!check.pending && graded && <ResultCard grade={graded} original={answers[index]!.answer} reference={current.en} />}
          </div>
        )
      )}
    </div>
  );
}

function Summary({
  items,
  answers,
  avg,
  onReview,
  onNew,
  pending,
}: {
  items: TranslationItem[];
  answers: Record<number, Answer>;
  avg: number;
  onReview: (i: number) => void;
  onNew: () => void;
  pending: boolean;
}) {
  const scored = Object.values(answers).filter((a) => a.grade).length;
  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-4 rounded-2xl border bg-card p-4 sm:p-5"
      aria-label="Results"
    >
      <div className="flex items-center gap-4">
        <ScoreRing score={Math.round(avg)} size={72} />
        <div>
          <p className="text-lg font-semibold tracking-tight">Set complete</p>
          <p className="text-sm text-muted-foreground">
            {scored} of {items.length} checked · average <span className="font-semibold text-foreground tabular-nums">{avg.toFixed(1)}</span>
            /10
          </p>
        </div>
      </div>
      <ul className="divide-y rounded-xl border">
        {items.map((it, i) => {
          const a = answers[i];
          return (
            <li key={i}>
              <button
                type="button"
                onClick={() => onReview(i)}
                className="flex w-full cursor-pointer items-start gap-3 px-3 py-2.5 text-left text-sm hover:bg-muted/50"
              >
                <span
                  className={cn(
                    "mt-0.5 inline-flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums",
                    a?.grade ? cn("text-background", DOT[scoreTone(a.grade.score)]) : "bg-muted text-muted-foreground",
                  )}
                >
                  {a?.grade ? a.grade.score : "–"}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block">{it.vi}</span>
                  <span className="block text-xs text-muted-foreground">{a?.grade ? a.grade.corrected : it.en}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <div className="flex justify-end">
        <Button type="button" onClick={onNew} loading={pending} className="w-full sm:w-auto">
          <RefreshCw /> New sentences
        </Button>
      </div>
    </motion.section>
  );
}
