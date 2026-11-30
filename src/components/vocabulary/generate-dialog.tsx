"use client";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, Check, RefreshCw, Sparkles, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, NativeSelect, Skeleton } from "@/components/ui/misc";
import { toast } from "sonner";
import { Switch } from "@/components/ui/primitives";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAction } from "@/hooks/use-action";
import { cn } from "@/lib/utils";
import { AI_MAX_WORDS, AI_MIN_WORDS, CEFR_LABELS, CEFR_LEVELS, TOPIC_SUGGESTIONS, difficultyFor, toCefr, type CefrLevel, type GeneratedWord } from "@/features/vocabulary/ai";
import { generateVocabularyAction } from "@/features/vocabulary/generate-actions";
import { saveGeneratedWordsAction } from "@/features/vocabulary/actions";

export interface GenerateSettings {
  topic: string;
  level: CefrLevel;
  count: number;
}

/** Topic + CEFR level + 10–30 slider. Shared by the learner dialog and the teacher's assignment dialog. */
export function GenerateControls({ value, onChange, idPrefix = "gen" }: { value: GenerateSettings; onChange: (v: GenerateSettings) => void; idPrefix?: string }) {
  return (
    <div className="space-y-4">
      <Field label="Topic" htmlFor={`${idPrefix}-topic`}>
        <Input
          id={`${idPrefix}-topic`}
          value={value.topic}
          onChange={(e) => onChange({ ...value, topic: e.target.value })}
          placeholder="e.g. Airport and travel, Job interviews, Cooking"
          maxLength={80}
        />
      </Field>
      <div className="-mt-2 flex flex-wrap gap-1.5">
        {TOPIC_SUGGESTIONS.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => onChange({ ...value, topic: t })}
            className={cn(
              "cursor-pointer rounded-full border px-2.5 py-1 text-xs transition-colors hover:border-foreground/30",
              value.topic === t ? "border-foreground bg-foreground text-background" : "text-muted-foreground",
            )}
          >
            {t}
          </button>
        ))}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Level" htmlFor={`${idPrefix}-level`}>
          <NativeSelect id={`${idPrefix}-level`} value={value.level} onChange={(e) => onChange({ ...value, level: e.target.value as CefrLevel })}>
            {CEFR_LEVELS.map((l) => (
              <option key={l} value={l}>
                {CEFR_LABELS[l]}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label={`Number of words: ${value.count}`} htmlFor={`${idPrefix}-count`}>
          <div className="flex h-10 items-center gap-3">
            <span className="text-xs tabular-nums text-muted-foreground">{AI_MIN_WORDS}</span>
            <input
              id={`${idPrefix}-count`}
              type="range"
              min={AI_MIN_WORDS}
              max={AI_MAX_WORDS}
              step={1}
              value={value.count}
              onChange={(e) => onChange({ ...value, count: Number(e.target.value) })}
              className="h-1.5 flex-1 cursor-pointer accent-[var(--primary)]"
            />
            <span className="text-xs tabular-nums text-muted-foreground">{AI_MAX_WORDS}</span>
          </div>
        </Field>
      </div>
    </div>
  );
}

export function AiNotReady() {
  return (
    <p className="rounded-xl border border-dashed bg-muted/40 p-3 text-xs text-muted-foreground">
      AI generation isn&apos;t set up on this server yet. An administrator needs to add a free Groq API key (<code>GROQ_API_KEY</code>) to the server settings.
    </p>
  );
}

function speak(text: string) {
  try {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "en-US";
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
  } catch {}
}

function LoadingList({ count, topic }: { count: number; topic: string }) {
  return (
    <div className="space-y-3 py-2">
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Sparkles className="size-4 animate-pulse" /> Writing {count} words about “{topic}”…
      </p>
      {Array.from({ length: 5 }).map((_, i) => (
        <div key={i} className="rounded-xl border p-3" style={{ opacity: 1 - i * 0.15 }}>
          <Skeleton className="h-4 w-32" />
          <Skeleton className="mt-2 h-3 w-3/4" />
        </div>
      ))}
    </div>
  );
}

export function GenerateVocabularyDialog({
  open,
  onOpenChange,
  levels,
  defaultLevelId,
  aiReady,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  levels: { id: string; code: string; name: string }[];
  defaultLevelId: string | null;
  aiReady: boolean;
}) {
  const gen = useAction();
  const save = useAction();
  const startLevel = levels.find((l) => l.id === defaultLevelId) ?? levels[0];
  const [settings, setSettings] = useState<GenerateSettings>({ topic: "", level: toCefr(startLevel?.code), count: 15 });
  const [saveLevelId, setSaveLevelId] = useState(startLevel?.id ?? "");
  const [words, setWords] = useState<GeneratedWord[] | null>(null);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [makeCollection, setMakeCollection] = useState(true);
  const [lastTopic, setLastTopic] = useState("");

  useEffect(() => {
    if (!open) {
      setWords(null);
      setPicked(new Set());
    }
  }, [open]);

  const generate = () => {
    const topic = settings.topic.trim();
    setLastTopic(topic);
    setWords(null);
    void gen.run(() => generateVocabularyAction({ ...settings, topic, levelId: saveLevelId || null }), {
      success: false,
      onSuccess: (d) => {
        if (!d) return;
        setWords(d.words);
        setPicked(new Set(d.words.map((_, i) => i)));
      },
    });
  };

  const collectionName = useMemo(() => `${lastTopic.charAt(0).toUpperCase()}${lastTopic.slice(1)} (${settings.level})`, [lastTopic, settings.level]);
  const chosen = words ? words.filter((_, i) => picked.has(i)) : [];

  const toggle = (i: number) =>
    setPicked((p) => {
      const n = new Set(p);
      if (n.has(i)) n.delete(i);
      else n.add(i);
      return n;
    });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent wide>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="size-5" /> Generate vocabulary with AI
          </DialogTitle>
          <DialogDescription>
            {words ? "Untick anything you don't want, then add the rest to your list." : `Pick a topic and level — get ${AI_MIN_WORDS}–${AI_MAX_WORDS} words with IPA, Vietnamese meaning, definition and example.`}
          </DialogDescription>
        </DialogHeader>

        <AnimatePresence mode="wait" initial={false}>
          {gen.pending ? (
            <motion.div key="loading" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <LoadingList count={settings.count} topic={lastTopic} />
            </motion.div>
          ) : words ? (
            <motion.div key="results" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                <span>
                  <span className="font-semibold text-foreground">{chosen.length}</span> of {words.length} selected · {lastTopic} · {settings.level}
                </span>
                <span className="flex gap-3">
                  <button type="button" className="cursor-pointer hover:text-foreground" onClick={() => setPicked(new Set(words.map((_, i) => i)))}>
                    Select all
                  </button>
                  <button type="button" className="cursor-pointer hover:text-foreground" onClick={() => setPicked(new Set())}>
                    Clear
                  </button>
                </span>
              </div>
              <ul className="kt-stagger max-h-[46dvh] space-y-2 overflow-y-auto overscroll-contain pr-1">
                {words.map((w, i) => {
                  const on = picked.has(i);
                  return (
                    <li key={w.word}>
                      <div
                        role="checkbox"
                        aria-checked={on}
                        tabIndex={0}
                        onClick={() => toggle(i)}
                        onKeyDown={(e) => {
                          if (e.key === " " || e.key === "Enter") {
                            e.preventDefault();
                            toggle(i);
                          }
                        }}
                        className={cn(
                          "flex cursor-pointer gap-3 rounded-xl border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-foreground/6",
                          on ? "border-foreground/30 bg-card" : "bg-muted/40 opacity-60",
                        )}
                      >
                        <span className={cn("mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-md border transition-colors", on && "border-foreground bg-foreground text-background")}>
                          {on && <Check className="size-3.5" strokeWidth={3} />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                            <span className="font-semibold">{w.word}</span>
                            {w.pronunciation && <span className="font-mono text-xs text-muted-foreground">{w.pronunciation}</span>}
                            {w.partOfSpeech && <span className="rounded-full bg-foreground/[0.06] px-2 py-0.5 text-[10px] font-medium">{w.partOfSpeech}</span>}
                            {w.vietnameseMeaning && <span className="text-sm">· {w.vietnameseMeaning}</span>}
                          </span>
                          {w.definition && <span className="mt-0.5 block text-xs text-muted-foreground">{w.definition}</span>}
                          {w.example && <span className="mt-1 block text-xs italic text-foreground/80">“{w.example}”</span>}
                        </span>
                        <button
                          type="button"
                          aria-label={`Listen to ${w.word}`}
                          className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground"
                          onClick={(e) => {
                            e.stopPropagation();
                            speak(w.word);
                          }}
                        >
                          <Volume2 className="size-3.5" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
              <div className="grid gap-3 sm:grid-cols-2">
                {levels.length > 1 && (
                  <Field label="Save to level" htmlFor="gen-save-level">
                    <NativeSelect id="gen-save-level" value={saveLevelId} onChange={(e) => setSaveLevelId(e.target.value)}>
                      {levels.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.code} · {l.name}
                        </option>
                      ))}
                    </NativeSelect>
                  </Field>
                )}
                <label className={cn("flex items-center justify-between gap-3 rounded-xl border p-3 text-sm", levels.length <= 1 && "sm:col-span-2")}>
                  <span className="min-w-0">
                    Also make a collection
                    <span className="block truncate text-xs text-muted-foreground">“{collectionName}” — study it as a flashcard deck</span>
                  </span>
                  <Switch checked={makeCollection} onCheckedChange={setMakeCollection} aria-label="Also make a collection" />
                </label>
              </div>
              <DialogFooter className="sm:justify-between">
                <div className="flex gap-2">
                  <Button type="button" variant="ghost" onClick={() => setWords(null)}>
                    <ArrowLeft /> Change
                  </Button>
                  <Button type="button" variant="outline" onClick={generate}>
                    <RefreshCw /> Regenerate
                  </Button>
                </div>
                <Button
                  type="button"
                  loading={save.pending}
                  disabled={!chosen.length}
                  onClick={() =>
                    void save.run(
                      () =>
                        saveGeneratedWordsAction({
                          levelId: saveLevelId || null,
                          topic: lastTopic,
                          difficulty: difficultyFor(settings.level),
                          words: chosen,
                          collectionName: makeCollection ? collectionName : null,
                        }),
                      {
                        success: false,
                        onSuccess: (r) => {
                          if (!r) return;
                          toast.success(`Added ${r.added} word${r.added === 1 ? "" : "s"}${r.skipped ? ` · ${r.skipped} already in your list` : ""}`);
                          onOpenChange(false);
                        },
                      },
                    )
                  }
                >
                  <Check /> Add {chosen.length} word{chosen.length === 1 ? "" : "s"}
                </Button>
              </DialogFooter>
            </motion.div>
          ) : (
            <motion.form
              key="form"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                generate();
              }}
            >
              {!aiReady && <AiNotReady />}
              <GenerateControls value={settings} onChange={setSettings} />
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={!aiReady || settings.topic.trim().length < 2}>
                  <Sparkles /> Generate {settings.count} words
                </Button>
              </DialogFooter>
            </motion.form>
          )}
        </AnimatePresence>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Compact "generate with AI" panel for the teacher's vocabulary assignment:
 * fills the words textarea with `word - meaning - example` lines.
 */
export function AiListHelper({
  defaultTopic,
  defaultLevel,
  aiReady,
  onWords,
}: {
  defaultTopic: string;
  defaultLevel: CefrLevel;
  aiReady: boolean;
  onWords: (lines: string) => void;
}) {
  const { pending, run } = useAction();
  const [open, setOpen] = useState(false);
  const [settings, setSettings] = useState<GenerateSettings>({ topic: defaultTopic, level: defaultLevel, count: 15 });
  if (!open) {
    return (
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => {
          setSettings((s) => ({ ...s, topic: s.topic || defaultTopic, level: defaultLevel }));
          setOpen(true);
        }}
      >
        <Sparkles /> Generate words with AI
      </Button>
    );
  }
  return (
    <div className="space-y-4 rounded-2xl border bg-muted/30 p-4">
      <p className="flex items-center gap-2 text-sm font-medium">
        <Sparkles className="size-4" /> Generate with AI
      </p>
      {!aiReady && <AiNotReady />}
      <GenerateControls value={settings} onChange={setSettings} idPrefix="as-gen" />
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(false)}>
          Close
        </Button>
        <Button
          type="button"
          size="sm"
          loading={pending}
          disabled={!aiReady || settings.topic.trim().length < 2}
          onClick={() =>
            void run(() => generateVocabularyAction({ ...settings, topic: settings.topic.trim() }), {
              success: false,
              onSuccess: (d) => {
                if (!d) return;
                onWords(d.words.map((w) => [w.word, w.vietnameseMeaning, w.example].filter(Boolean).join(" - ")).join("\n"));
                toast.success(`${d.words.length} words added to the list — edit them before assigning.`);
                setOpen(false);
              },
            })
          }
        >
          <Sparkles /> Generate {settings.count} words
        </Button>
      </div>
    </div>
  );
}
