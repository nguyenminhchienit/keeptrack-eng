"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Check, Pencil, Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAction } from "@/hooks/use-action";
import { addLevelGoalAction, deleteLevelGoalAction, moveLevelGoalAction, updateLevelGoalAction } from "@/features/admin/levels-actions";

export function LevelGoalsEditor({ levelId, goals }: { levelId: string; goals: { id: string; title: string; description: string | null }[] }) {
  const { pending, run } = useAction();
  const [title, setTitle] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  return (
    <div className="space-y-2">
      {goals.length === 0 && <p className="text-sm text-muted-foreground">No learning goals defined for this level yet.</p>}
      {goals.map((g, i) => (
        <div key={g.id} className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm">
          <span className="flex size-5 shrink-0 items-center justify-center rounded bg-primary/10 text-[11px] font-semibold text-primary">{i + 1}</span>
          {editing === g.id ? (
            <form
              className="flex flex-1 gap-1"
              onSubmit={(e) => {
                e.preventDefault();
                void run(() => updateLevelGoalAction(g.id, { title: draft }), { onSuccess: () => setEditing(null) });
              }}
            >
              <Input value={draft} onChange={(e) => setDraft(e.target.value)} className="h-7" autoFocus />
              <Button size="icon-sm" type="submit" aria-label="Save goal">
                <Check />
              </Button>
              <Button size="icon-sm" variant="ghost" type="button" onClick={() => setEditing(null)} aria-label="Cancel">
                <X />
              </Button>
            </form>
          ) : (
            <>
              <span className="flex-1">{g.title}</span>
              <Button size="icon-sm" variant="ghost" disabled={i === 0} onClick={() => void run(() => moveLevelGoalAction(g.id, -1), { success: false })} aria-label="Move up">
                <ArrowUp />
              </Button>
              <Button size="icon-sm" variant="ghost" disabled={i === goals.length - 1} onClick={() => void run(() => moveLevelGoalAction(g.id, 1), { success: false })} aria-label="Move down">
                <ArrowDown />
              </Button>
              <Button
                size="icon-sm"
                variant="ghost"
                onClick={() => {
                  setEditing(g.id);
                  setDraft(g.title);
                }}
                aria-label="Edit goal"
              >
                <Pencil />
              </Button>
              <Button size="icon-sm" variant="ghost" className="text-destructive" onClick={() => void run(() => deleteLevelGoalAction(g.id))} aria-label="Delete goal">
                <Trash2 />
              </Button>
            </>
          )}
        </div>
      ))}
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void run(() => addLevelGoalAction(levelId, { title }), { onSuccess: () => setTitle("") });
        }}
      >
        <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Hold a 5-minute conversation" />
        <Button type="submit" variant="outline" loading={pending} disabled={!title.trim()}>
          <Plus /> Add
        </Button>
      </form>
    </div>
  );
}
