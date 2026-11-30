"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, RefreshCw, Send, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Field, NativeSelect, Skeleton } from "@/components/ui/misc";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAction } from "@/hooks/use-action";
import { AI_MAX_WORDS, AI_MIN_WORDS, toCefr, type GeneratedWord } from "@/features/vocabulary/ai";
import { generateVocabularyAction } from "@/features/vocabulary/generate-actions";
import { createAssignmentAction } from "@/features/assignments/actions";
import { AiNotReady, GenerateControls, WordPickList, type GenerateSettings } from "@/components/vocabulary/generate-dialog";

interface ClassOption {
  id: string;
  name: string;
  levelCode: string;
  members: number;
}

/**
 * Teacher flow: class → topic, level, 10–30 words → review the AI list → assign it to the class.
 * Every member then finds it on their Vocabulary page.
 */
export function AiAssignDialog({
  open,
  onOpenChange,
  classes,
  defaultClassId,
  aiReady,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  classes: ClassOption[];
  defaultClassId: string;
  aiReady: boolean;
}) {
  const gen = useAction();
  const assign = useAction();
  const [classId, setClassId] = useState(defaultClassId);
  const cls = classes.find((c) => c.id === classId);
  const [settings, setSettings] = useState<GenerateSettings>({ topic: "", level: toCefr(cls?.levelCode), count: 15 });
  const [words, setWords] = useState<GeneratedWord[] | null>(null);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [title, setTitle] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [note, setNote] = useState("");

  useEffect(() => {
    if (open) {
      setClassId(defaultClassId);
      const c = classes.find((x) => x.id === defaultClassId);
      setSettings((s) => ({ ...s, level: toCefr(c?.levelCode) }));
    } else {
      setWords(null);
      setPicked(new Set());
      setTitle("");
      setDueDate("");
      setNote("");
    }
  }, [open, defaultClassId, classes]);

  const generate = () => {
    const topic = settings.topic.trim();
    setWords(null);
    void gen.run(() => generateVocabularyAction({ ...settings, topic }), {
      success: false,
      onSuccess: (d) => {
        if (!d) return;
        setWords(d.words);
        setPicked(new Set(d.words.map((_, i) => i)));
        setTitle((t) => t || `${topic.charAt(0).toUpperCase()}${topic.slice(1)} (${settings.level})`);
      },
    });
  };

  const chosen = words ? words.filter((_, i) => picked.has(i)) : [];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent wide>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="size-5" /> Generate vocabulary for a class
          </DialogTitle>
          <DialogDescription>
            {words
              ? `Untick words you don't want. Everyone in ${cls?.name ?? "the class"} gets the list on their Vocabulary page.`
              : `Pick the class, a topic and a level — the AI writes ${AI_MIN_WORDS}–${AI_MAX_WORDS} words with IPA, Vietnamese meaning, definition and example.`}
          </DialogDescription>
        </DialogHeader>

        <AnimatePresence mode="wait" initial={false}>
          {gen.pending ? (
            <motion.div key="loading" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-3 py-2">
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <Sparkles className="size-4 animate-pulse" /> Writing {settings.count} words about “{settings.topic.trim()}”…
              </p>
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="rounded-xl border p-3" style={{ opacity: 1 - i * 0.15 }}>
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="mt-2 h-3 w-3/4" />
                </div>
              ))}
            </motion.div>
          ) : words ? (
            <motion.form
              key="results"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                void assign.run(
                  () =>
                    createAssignmentAction({
                      kind: "VOCABULARY",
                      classroomId: classId,
                      title,
                      description: note,
                      dueDate,
                      wordsData: chosen.map((w) => ({
                        word: w.word,
                        meaning: w.vietnameseMeaning,
                        example: w.example,
                        pronunciation: w.pronunciation,
                        partOfSpeech: w.partOfSpeech,
                        definition: w.definition,
                      })),
                    }),
                  {
                    success: false,
                    onSuccess: (r) => {
                      toast.success(`Assigned ${chosen.length} words to ${cls?.name ?? "the class"}${r ? ` · ${r.learners} learner${r.learners === 1 ? "" : "s"}` : ""}`);
                      onOpenChange(false);
                    },
                  },
                );
              }}
            >
              <WordPickList words={words} picked={picked} onChange={setPicked} caption={`${cls?.name ?? ""} · ${settings.level}`} />
              <div className="grid gap-3 sm:grid-cols-[1fr_11rem]">
                <Field label="List name" htmlFor="ai-as-title">
                  <Input id="ai-as-title" value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={200} />
                </Field>
                <Field label="Due date (optional)" htmlFor="ai-as-due">
                  <Input id="ai-as-due" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
                </Field>
              </div>
              <Field label="Note for learners (optional)" htmlFor="ai-as-note">
                <Textarea id="ai-as-note" value={note} onChange={(e) => setNote(e.target.value)} className="min-h-14" />
              </Field>
              <DialogFooter className="sm:justify-between">
                <div className="flex gap-2">
                  <Button type="button" variant="ghost" onClick={() => setWords(null)}>
                    <ArrowLeft /> Change
                  </Button>
                  <Button type="button" variant="outline" onClick={generate}>
                    <RefreshCw /> Regenerate
                  </Button>
                </div>
                <Button type="submit" loading={assign.pending} disabled={!chosen.length || !title.trim()}>
                  <Send /> Assign {chosen.length} word{chosen.length === 1 ? "" : "s"}
                </Button>
              </DialogFooter>
            </motion.form>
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
              <Field label="Class" htmlFor="ai-as-class">
                <NativeSelect
                  id="ai-as-class"
                  value={classId}
                  onChange={(e) => {
                    setClassId(e.target.value);
                    const c = classes.find((x) => x.id === e.target.value);
                    setSettings((s) => ({ ...s, level: toCefr(c?.levelCode) }));
                  }}
                  required
                  placeholder="Choose a class"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} · {c.levelCode} ({c.members} learner{c.members === 1 ? "" : "s"})
                    </option>
                  ))}
                </NativeSelect>
              </Field>
              <GenerateControls value={settings} onChange={setSettings} idPrefix="ai-as" />
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={!aiReady || !classId || settings.topic.trim().length < 2}>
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
