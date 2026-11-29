"use client";

import { useState } from "react";
import { Check, Pencil, Plus, Trash2, X } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, ConfirmDialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Badge, Field } from "@/components/ui/misc";
import { Checkbox } from "@/components/ui/primitives";
import { useAction } from "@/hooks/use-action";
import { TASK_STATUSES, TASK_STATUS_LABELS, type TaskStatus } from "@/lib/constants";
import { saveUnitAction } from "@/features/tracking/actions";
import { createLessonAction, deleteLessonAction, deleteUnitAction, toggleLessonAction, updateLessonAction } from "@/features/homework/actions";
import type { HomeworkCourse, HomeworkTaskRow, HomeworkUnit } from "@/features/homework/queries";
import { StatusBadge } from "./task-views";

export function UnitDialog({
  unit,
  course,
  tasks,
  today,
  onClose,
  onAddTask,
  onOpenTask,
}: {
  unit: HomeworkUnit | null;
  course: HomeworkCourse | null;
  tasks: HomeworkTaskRow[];
  today: string;
  onClose: () => void;
  onAddTask: (unitId: string) => void;
  onOpenTask: (t: HomeworkTaskRow) => void;
}) {
  return (
    <Dialog open={!!unit} onOpenChange={(o) => !o && onClose()}>
      <DialogContent wide>
        {unit && course && <UnitBody key={unit.id} unit={unit} course={course} tasks={tasks.filter((t) => t.unitId === unit.id)} today={today} onClose={onClose} onAddTask={onAddTask} onOpenTask={onOpenTask} />}
      </DialogContent>
    </Dialog>
  );
}

function UnitBody({
  unit,
  course,
  tasks,
  today,
  onClose,
  onAddTask,
  onOpenTask,
}: {
  unit: HomeworkUnit;
  course: HomeworkCourse;
  tasks: HomeworkTaskRow[];
  today: string;
  onClose: () => void;
  onAddTask: (unitId: string) => void;
  onOpenTask: (t: HomeworkTaskRow) => void;
}) {
  const { pending, run } = useAction();
  const [title, setTitle] = useState(unit.title);
  const [description, setDescription] = useState(unit.description ?? "");
  const [status, setStatus] = useState<TaskStatus>(unit.status as TaskStatus);
  const [date, setDate] = useState(unit.completedDate ?? today);
  const [notes, setNotes] = useState(unit.notes ?? "");
  const [newLesson, setNewLesson] = useState("");
  const [editLesson, setEditLesson] = useState<string | null>(null);
  const [lessonDraft, setLessonDraft] = useState("");

  const doneTasks = tasks.filter((t) => t.status === "COMPLETED").length;

  return (
    <>
      <DialogHeader>
        <div className="flex items-center gap-2">
          <Badge>Unit {unit.number}</Badge>
          <DialogTitle>{course.title}</DialogTitle>
        </div>
        <DialogDescription>{course.linked ? "Linked to your Keep-Track Sheet — changes update the grid." : "Custom course unit."}</DialogDescription>
      </DialogHeader>

      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void run(() => saveUnitAction({ unitId: unit.id, title, description, status, completedDate: status === "COMPLETED" ? date : null, notes }), { onSuccess: onClose });
        }}
      >
        <div className="grid grid-cols-3 gap-2">
          {TASK_STATUSES.map((s) => (
            <button
              type="button"
              key={s}
              onClick={() => setStatus(s)}
              className={`cursor-pointer rounded-lg border px-2 py-2 text-xs font-medium transition sm:text-sm ${status === s ? "border-primary bg-primary/10 text-primary" : "hover:bg-accent"}`}
            >
              {TASK_STATUS_LABELS[s]}
            </button>
          ))}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Unit title" htmlFor="u-title">
            <Input id="u-title" value={title} onChange={(e) => setTitle(e.target.value)} required />
          </Field>
          <Field label="Completion date" htmlFor="u-date">
            <Input id="u-date" type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} disabled={status !== "COMPLETED"} />
          </Field>
        </div>
        <Field label="Description" htmlFor="u-desc">
          <Textarea id="u-desc" value={description} onChange={(e) => setDescription(e.target.value)} className="min-h-16" />
        </Field>
        <Field label="Notes" htmlFor="u-notes">
          <Textarea id="u-notes" value={notes} onChange={(e) => setNotes(e.target.value)} className="min-h-14" />
        </Field>

        {/* Lessons */}
        <div className="space-y-2 rounded-lg border p-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Lessons</p>
          {unit.lessons.length === 0 && <p className="text-xs text-muted-foreground">No lessons yet.</p>}
          {unit.lessons.map((l) => (
            <div key={l.id} className="group flex items-center gap-2 text-sm">
              <Checkbox checked={l.isCompleted} onCheckedChange={(v) => void run(() => toggleLessonAction(l.id, v === true), { success: false })} aria-label={`Complete ${l.title}`} />
              {editLesson === l.id ? (
                <>
                  <Input className="h-7" value={lessonDraft} onChange={(e) => setLessonDraft(e.target.value)} autoFocus />
                  <Button type="button" size="icon-sm" aria-label="Save lesson" onClick={() => void run(() => updateLessonAction(l.id, { title: lessonDraft }), { onSuccess: () => setEditLesson(null) })}>
                    <Check />
                  </Button>
                  <Button type="button" size="icon-sm" variant="ghost" aria-label="Cancel" onClick={() => setEditLesson(null)}>
                    <X />
                  </Button>
                </>
              ) : (
                <>
                  <span className={`flex-1 ${l.isCompleted ? "text-muted-foreground line-through" : ""}`}>{l.title}</span>
                  <Button
                    type="button"
                    size="icon-sm"
                    variant="ghost"
                    className="size-7"
                    aria-label="Edit lesson"
                    onClick={() => {
                      setEditLesson(l.id);
                      setLessonDraft(l.title);
                    }}
                  >
                    <Pencil className="size-3.5" />
                  </Button>
                  <Button type="button" size="icon-sm" variant="ghost" className="size-7 text-destructive hover:text-destructive" aria-label="Delete lesson" onClick={() => void run(() => deleteLessonAction(l.id))}>
                    <Trash2 className="size-3.5" />
                  </Button>
                </>
              )}
            </div>
          ))}
          <div className="flex gap-2">
            <Input className="h-8" value={newLesson} onChange={(e) => setNewLesson(e.target.value)} placeholder="New lesson title" />
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={!newLesson.trim()}
              onClick={() => void run(() => createLessonAction(unit.id, { title: newLesson }), { onSuccess: () => setNewLesson("") })}
            >
              <Plus /> Add
            </Button>
          </div>
        </div>

        {/* Tasks */}
        <div className="space-y-2 rounded-lg border p-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Tasks {tasks.length > 0 && `· ${doneTasks}/${tasks.length} done`}
            </p>
            <Button type="button" size="sm" variant="ghost" className="text-primary" onClick={() => onAddTask(unit.id)}>
              <Plus /> Add task
            </Button>
          </div>
          {tasks.length === 0 && <p className="text-xs text-muted-foreground">No homework tasks for this unit.</p>}
          {tasks.map((t) => (
            <button type="button" key={t.id} onClick={() => onOpenTask(t)} className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent">
              <span className="truncate">{t.title}</span>
              <StatusBadge status={t.status} />
            </button>
          ))}
          {tasks.length > 0 && doneTasks === tasks.length && status !== "COMPLETED" && (
            <div className="flex items-center justify-between rounded-md bg-success/10 px-2 py-1.5 text-xs text-success">
              <span>All tasks are completed.</span>
              <button type="button" className="cursor-pointer font-medium underline" onClick={() => setStatus("COMPLETED")}>
                Mark unit completed
              </button>
            </div>
          )}
        </div>

        <DialogFooter className="sm:justify-between">
          {!course.linked ? (
            <ConfirmDialog
              trigger={
                <Button type="button" variant="ghost" className="text-destructive hover:bg-destructive/10 hover:text-destructive">
                  <Trash2 /> Delete unit
                </Button>
              }
              title="Delete this unit?"
              description="Its lessons and tasks will be deleted too."
              confirmLabel="Delete"
              onConfirm={async () => void (await run(() => deleteUnitAction(unit.id), { onSuccess: onClose }))}
            />
          ) : (
            <span />
          )}
          <Button type="submit" loading={pending}>
            Save unit
          </Button>
        </DialogFooter>
      </form>
    </>
  );
}
