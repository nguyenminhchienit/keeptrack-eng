"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { FileUp } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { Field, NativeSelect } from "@/components/ui/misc";
import { useAction } from "@/hooks/use-action";
import { importVocabularyAction } from "@/features/vocabulary/actions";
import { VOCAB_CSV_COLUMNS, parseVocabularyCsv } from "@/features/vocabulary/csv";

const SAMPLE = `${VOCAB_CSV_COLUMNS.join(",")}
improve,/ɪmˈpruːv/,verb,to make something better,cải thiện,I want to improve my English.,enhance,worsen,"study, daily",EASY`;

export function ImportDialog({
  open,
  onOpenChange,
  levels,
  collections,
  defaultLevelId,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  levels: { id: string; name: string }[];
  collections: { id: string; name: string }[];
  defaultLevelId: string | null;
}) {
  const [csv, setCsv] = useState("");
  const [levelId, setLevelId] = useState(defaultLevelId ?? "");
  const [collectionId, setCollectionId] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const { pending, run } = useAction();
  useEffect(() => {
    if (open) setLevelId(defaultLevelId ?? "");
  }, [open, defaultLevelId]);

  const rows = csv.trim() ? parseVocabularyCsv(csv) : [];
  const valid = rows.filter((r) => r.word).length;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent wide>
        <DialogHeader>
          <DialogTitle>Import vocabulary</DialogTitle>
          <DialogDescription>
            Paste CSV or choose a .csv file. Columns: <span className="font-mono text-[11px]">{VOCAB_CSV_COLUMNS.join(", ")}</span>. A header row is optional. Duplicate
            words in the same level are skipped.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap gap-2">
          <input
            ref={fileRef}
            type="file"
            accept=".csv,text/csv,text/plain"
            className="hidden"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              if (file.size > 2_000_000) return void toast.error("File is too large (max 2 MB)");
              setCsv(await file.text());
            }}
          />
          <Button type="button" variant="outline" size="sm" onClick={() => fileRef.current?.click()}>
            <FileUp /> Choose CSV file
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={() => setCsv(SAMPLE)}>
            Insert example
          </Button>
        </div>
        <Textarea value={csv} onChange={(e) => setCsv(e.target.value)} className="min-h-40 font-mono text-xs" placeholder={SAMPLE} aria-label="CSV content" />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Level" htmlFor="imp-level">
            <NativeSelect id="imp-level" value={levelId} onChange={(e) => setLevelId(e.target.value)}>
              {levels.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Add to collection (optional)" htmlFor="imp-col">
            <NativeSelect id="imp-col" value={collectionId} onChange={(e) => setCollectionId(e.target.value)}>
              <option value="">None</option>
              {collections.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </NativeSelect>
          </Field>
        </div>
        <DialogFooter className="sm:items-center sm:justify-between">
          <p className="text-xs text-muted-foreground">{rows.length ? `${valid} word(s) detected` : "Nothing to import yet"}</p>
          <Button
            disabled={!valid}
            loading={pending}
            onClick={() =>
              void run(() => importVocabularyAction({ csv, levelId: levelId || null, collectionId: collectionId || null }), {
                success: false,
                onSuccess: (r) => {
                  if (!r) return;
                  toast.success(`Imported ${r.created} word(s)`, { description: `${r.skipped} duplicate(s) skipped · ${r.invalid} invalid row(s)` });
                  setCsv("");
                  onOpenChange(false);
                },
              })
            }
          >
            Import
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
