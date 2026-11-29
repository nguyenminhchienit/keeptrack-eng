"use client";

import { useState } from "react";
import { FolderOpen, Layers, Pencil, Plus, School, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Badge, EmptyState, Field } from "@/components/ui/misc";
import { ConfirmDialog, Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAction } from "@/hooks/use-action";
import { formatDateKey } from "@/lib/dates";
import { createCollectionAction, deleteCollectionAction, updateCollectionAction } from "@/features/vocabulary/actions";
import type { CollectionListItem } from "@/features/vocabulary/queries";

export function CollectionDialog({ open, onOpenChange, collection }: { open: boolean; onOpenChange: (o: boolean) => void; collection: CollectionListItem | null }) {
  const [name, setName] = useState(collection?.name ?? "");
  const [description, setDescription] = useState(collection?.description ?? "");
  const { pending, run } = useAction();
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (o) {
          setName(collection?.name ?? "");
          setDescription(collection?.description ?? "");
        }
        onOpenChange(o);
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{collection ? "Edit collection" : "New collection"}</DialogTitle>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            const input = { name, description };
            if (collection) void run(() => updateCollectionAction(collection.id, input), { onSuccess: () => onOpenChange(false) });
            else
              void run(() => createCollectionAction(input), {
                onSuccess: () => {
                  setName("");
                  setDescription("");
                  onOpenChange(false);
                },
              });
          }}
        >
          <Field label="Name" htmlFor="col-name">
            <Input id="col-name" value={name} onChange={(e) => setName(e.target.value)} required autoFocus />
          </Field>
          <Field label="Description" htmlFor="col-desc">
            <Textarea id="col-desc" value={description} onChange={(e) => setDescription(e.target.value)} className="min-h-16" />
          </Field>
          <DialogFooter>
            <Button type="submit" loading={pending}>
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function CollectionsPanel({
  collections,
  onOpen,
  onStudy,
}: {
  collections: CollectionListItem[];
  onOpen: (id: string) => void;
  onStudy: (id: string) => void;
}) {
  const [editing, setEditing] = useState<CollectionListItem | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const { run } = useAction();
  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button
          size="sm"
          onClick={() => {
            setEditing(null);
            setDialogOpen(true);
          }}
        >
          <Plus /> New collection
        </Button>
      </div>
      {collections.length === 0 ? (
        <EmptyState icon={FolderOpen} title="No collections yet" description="Group words by topic, unit or book — then study them as a flashcard deck or link them to spaced-repetition cells." />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {collections.map((c) => (
            <div key={c.id} className="flex flex-col rounded-2xl border bg-card p-4 shadow-soft">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  {c.assigned && (
                    <Badge variant="ink" className="mb-1.5 max-w-full" title={`Assigned by ${c.assigned.teacher}`}>
                      <School /> <span className="truncate">{c.assigned.className}</span>
                    </Badge>
                  )}
                  <p className="truncate font-medium">{c.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {c.count} word(s)
                    {c.assigned?.dueDate ? ` · due ${formatDateKey(c.assigned.dueDate, "MMM d")}` : ""}
                  </p>
                </div>
                {!c.assigned && (
                <div className="flex">
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label="Edit collection"
                    onClick={() => {
                      setEditing(c);
                      setDialogOpen(true);
                    }}
                  >
                    <Pencil />
                  </Button>
                  <ConfirmDialog
                    trigger={
                      <Button size="icon-sm" variant="ghost" className="text-destructive hover:text-destructive" aria-label="Delete collection">
                        <Trash2 />
                      </Button>
                    }
                    title={`Delete "${c.name}"?`}
                    description="The collection is removed. The words themselves are kept."
                    confirmLabel="Delete"
                    onConfirm={async () => void (await run(() => deleteCollectionAction(c.id)))}
                  />
                </div>
                )}
              </div>
              {c.description && <p className="mt-2 line-clamp-2 text-xs text-muted-foreground">{c.description}</p>}
              <div className="mt-auto flex gap-2 pt-3">
                <Button size="sm" variant="outline" onClick={() => onOpen(c.id)}>
                  <FolderOpen /> View words
                </Button>
                <Button size="sm" variant="secondary" disabled={!c.count} onClick={() => onStudy(c.id)}>
                  <Layers /> Flashcards
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
      <CollectionDialog open={dialogOpen} onOpenChange={setDialogOpen} collection={editing} />
    </div>
  );
}
