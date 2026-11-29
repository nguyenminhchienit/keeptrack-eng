"use client";

import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Field, NativeSelect } from "@/components/ui/misc";
import { Checkbox } from "@/components/ui/primitives";
import { useAction } from "@/hooks/use-action";
import { DIFFICULTIES, type Difficulty } from "@/lib/constants";
import { createVocabularyAction, updateVocabularyAction } from "@/features/vocabulary/actions";
import type { CollectionListItem, VocabularyListItem } from "@/features/vocabulary/queries";

const POS = ["noun", "verb", "adjective", "adverb", "phrase", "phrasal verb", "idiom", "preposition", "conjunction", "pronoun", "interjection"];

type FormState = {
  word: string;
  pronunciation: string;
  partOfSpeech: string;
  definition: string;
  vietnameseMeaning: string;
  example: string;
  synonyms: string;
  antonyms: string;
  tags: string;
  difficulty: Difficulty;
  notes: string;
  levelId: string;
  collectionIds: string[];
};

function initial(item: VocabularyListItem | null, defaultLevelId: string | null): FormState {
  return {
    word: item?.word ?? "",
    pronunciation: item?.pronunciation ?? "",
    partOfSpeech: item?.partOfSpeech ?? "",
    definition: item?.definition ?? "",
    vietnameseMeaning: item?.vietnameseMeaning ?? "",
    example: item?.example ?? "",
    synonyms: item?.synonyms ?? "",
    antonyms: item?.antonyms ?? "",
    tags: item?.tags ?? "",
    difficulty: (item?.difficulty as Difficulty) ?? "MEDIUM",
    notes: item?.notes ?? "",
    levelId: item ? item.levelId ?? "" : defaultLevelId ?? "",
    collectionIds: item?.collectionIds ?? [],
  };
}

export function VocabularyFormDialog({
  open,
  onOpenChange,
  item,
  levels,
  collections,
  defaultLevelId,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  item: VocabularyListItem | null;
  levels: { id: string; code: string; name: string }[];
  collections: CollectionListItem[];
  defaultLevelId: string | null;
}) {
  const [f, setF] = useState<FormState>(() => initial(item, defaultLevelId));
  const [keepOpen, setKeepOpen] = useState(false);
  const { pending, run } = useAction();
  useEffect(() => {
    if (open) setF(initial(item, defaultLevelId));
  }, [open, item, defaultLevelId]);

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setF((s) => ({ ...s, [k]: v }));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const payload = { ...f, levelId: f.levelId || null };
    if (item) {
      void run(() => updateVocabularyAction(item.id, payload), { onSuccess: () => onOpenChange(false) });
    } else {
      void run(() => createVocabularyAction(payload), {
        onSuccess: () => {
          if (keepOpen) setF({ ...initial(null, f.levelId || defaultLevelId), collectionIds: f.collectionIds, tags: f.tags });
          else onOpenChange(false);
        },
      });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent wide>
        <DialogHeader>
          <DialogTitle>{item ? "Edit word" : "Add vocabulary"}</DialogTitle>
          <DialogDescription>Words are reviewed with spaced repetition once added.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Word or phrase" htmlFor="v-word" className="sm:col-span-2">
              <Input id="v-word" value={f.word} onChange={(e) => set("word", e.target.value)} required autoFocus />
            </Field>
            <Field label="Pronunciation" htmlFor="v-pron">
              <Input id="v-pron" value={f.pronunciation} onChange={(e) => set("pronunciation", e.target.value)} placeholder="/ˈwɜːd/" />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Part of speech" htmlFor="v-pos">
              <Input id="v-pos" list="v-pos-list" value={f.partOfSpeech} onChange={(e) => set("partOfSpeech", e.target.value)} />
              <datalist id="v-pos-list">
                {POS.map((p) => (
                  <option key={p} value={p} />
                ))}
              </datalist>
            </Field>
            <Field label="Difficulty" htmlFor="v-diff">
              <NativeSelect id="v-diff" value={f.difficulty} onChange={(e) => set("difficulty", e.target.value as Difficulty)}>
                {DIFFICULTIES.map((d) => (
                  <option key={d} value={d}>
                    {d[0] + d.slice(1).toLowerCase()}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field label="Learning level" htmlFor="v-level">
              <NativeSelect id="v-level" value={f.levelId} onChange={(e) => set("levelId", e.target.value)}>
                {levels.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Vietnamese meaning" htmlFor="v-vi">
              <Input id="v-vi" value={f.vietnameseMeaning} onChange={(e) => set("vietnameseMeaning", e.target.value)} />
            </Field>
            <Field label="Tags" htmlFor="v-tags" hint="Comma separated">
              <Input id="v-tags" value={f.tags} onChange={(e) => set("tags", e.target.value)} placeholder="travel, work" />
            </Field>
          </div>
          <Field label="English definition" htmlFor="v-def">
            <Textarea id="v-def" value={f.definition} onChange={(e) => set("definition", e.target.value)} className="min-h-16" />
          </Field>
          <Field label="Example sentence" htmlFor="v-ex">
            <Textarea id="v-ex" value={f.example} onChange={(e) => set("example", e.target.value)} className="min-h-16" />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Synonyms" htmlFor="v-syn" hint="Comma separated">
              <Input id="v-syn" value={f.synonyms} onChange={(e) => set("synonyms", e.target.value)} />
            </Field>
            <Field label="Antonyms" htmlFor="v-ant" hint="Comma separated">
              <Input id="v-ant" value={f.antonyms} onChange={(e) => set("antonyms", e.target.value)} />
            </Field>
          </div>
          <Field label="Personal notes" htmlFor="v-notes">
            <Textarea id="v-notes" value={f.notes} onChange={(e) => set("notes", e.target.value)} className="min-h-14" />
          </Field>
          {collections.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-medium text-foreground/80">Collections</p>
              <div className="flex flex-wrap gap-x-4 gap-y-2">
                {collections.map((c) => (
                  <label key={c.id} className="flex cursor-pointer items-center gap-2 text-sm">
                    <Checkbox
                      checked={f.collectionIds.includes(c.id)}
                      onCheckedChange={(v) => set("collectionIds", v ? [...f.collectionIds, c.id] : f.collectionIds.filter((x) => x !== c.id))}
                    />
                    {c.name}
                  </label>
                ))}
              </div>
            </div>
          )}
          <DialogFooter className="sm:items-center sm:justify-between">
            {!item ? (
              <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
                <Checkbox checked={keepOpen} onCheckedChange={(v) => setKeepOpen(!!v)} /> Add another after saving
              </label>
            ) : (
              <span />
            )}
            <Button type="submit" loading={pending}>
              {item ? "Save changes" : "Add word"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
