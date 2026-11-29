"use client";

import { useEffect, useState } from "react";
import { Reorder, AnimatePresence, motion } from "framer-motion";
import { Check, GripVertical, Pencil, Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAction } from "@/hooks/use-action";
import { addMotivationAction, deleteMotivationAction, reorderMotivationsAction, updateMotivationAction } from "@/features/tracking/actions";

export interface Motivation {
  id: string;
  text: string;
}

export function MotivationsEditor({ items, compact }: { items: Motivation[]; compact?: boolean }) {
  const [list, setList] = useState(items);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [adding, setAdding] = useState(false);
  const [newText, setNewText] = useState("");
  const { pending, run } = useAction();

  useEffect(() => setList(items), [items]);

  const persistOrder = () => {
    const ids = list.map((m) => m.id);
    if (ids.join() !== items.map((m) => m.id).join()) void run(() => reorderMotivationsAction(ids), { success: false });
  };

  return (
    <div className="space-y-2">
      <Reorder.Group axis="y" values={list} onReorder={setList} className="space-y-1.5">
        {list.map((m, i) => (
          <Reorder.Item key={m.id} value={m} onDragEnd={persistOrder} className="group flex items-start gap-2 rounded-lg border bg-card px-2 py-2 text-sm">
            <GripVertical className="mt-0.5 size-4 shrink-0 cursor-grab text-muted-foreground/60 active:cursor-grabbing" aria-label="Drag to reorder" />
            <span className="mt-px flex size-5 shrink-0 items-center justify-center rounded bg-violet/10 text-[11px] font-semibold text-violet">{i + 1}</span>
            {editing === m.id ? (
              <form
                className="flex flex-1 gap-1"
                onSubmit={(e) => {
                  e.preventDefault();
                  void run(() => updateMotivationAction(m.id, draft), { onSuccess: () => setEditing(null) });
                }}
              >
                <Input autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} className="h-7" />
                <Button size="icon-sm" type="submit" loading={pending} aria-label="Save reason">
                  <Check />
                </Button>
                <Button size="icon-sm" type="button" variant="ghost" onClick={() => setEditing(null)} aria-label="Cancel editing">
                  <X />
                </Button>
              </form>
            ) : (
              <>
                <span className="flex-1 pt-px leading-snug">{m.text}</span>
                <div className={`flex gap-0.5 ${compact ? "" : "opacity-100 sm:opacity-0 sm:group-hover:opacity-100"} transition`}>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    className="size-7"
                    onClick={() => {
                      setEditing(m.id);
                      setDraft(m.text);
                    }}
                    aria-label="Edit reason"
                  >
                    <Pencil className="size-3.5" />
                  </Button>
                  <Button size="icon-sm" variant="ghost" className="size-7 text-destructive hover:text-destructive" onClick={() => void run(() => deleteMotivationAction(m.id))} aria-label="Delete reason">
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              </>
            )}
          </Reorder.Item>
        ))}
      </Reorder.Group>
      <AnimatePresence initial={false}>
        {adding ? (
          <motion.form
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="flex gap-1"
            onSubmit={(e) => {
              e.preventDefault();
              void run(() => addMotivationAction(newText), {
                onSuccess: () => {
                  setNewText("");
                  setAdding(false);
                },
              });
            }}
          >
            <Input autoFocus value={newText} onChange={(e) => setNewText(e.target.value)} placeholder="I want to master English because…" className="h-8" />
            <Button size="sm" type="submit" loading={pending}>
              Add
            </Button>
            <Button size="sm" variant="ghost" type="button" onClick={() => setAdding(false)}>
              Cancel
            </Button>
          </motion.form>
        ) : (
          <Button variant="ghost" size="sm" className="text-primary" onClick={() => setAdding(true)}>
            <Plus /> Add a reason
          </Button>
        )}
      </AnimatePresence>
    </div>
  );
}
