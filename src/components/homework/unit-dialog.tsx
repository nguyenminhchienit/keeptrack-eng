"use client";

import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Badge, Field } from "@/components/ui/misc";
import { Checkbox } from "@/components/ui/primitives";
import { useAction } from "@/hooks/use-action";
import { TASK_STATUSES, TASK_STATUS_LABELS, type TaskStatus } from "@/lib/constants";
import { saveUnitAction } from "@/features/tracking/actions";
import { toggleLessonAction } from "@/features/homework/actions";
import type { HomeworkCourse, HomeworkTaskRow, HomeworkUnit } from "@/features/homework/queries";
import { StatusBadge } from "./task-views";

export function UnitDialog({
  unit,
  course,
  tasks,
  today,
  onClose,
  onOpenTask,
}: {
  unit: HomeworkUnit | null;
  course: HomeworkCourse | null;
  tasks: HomeworkTaskRow[];
  today: string;
  onClose: () => void;
  onOpenTask: (t: HomeworkTaskRow) => void;
}) {
  return (
    <Dialog open={!!unit} onOpenChange={(o) => !o && onClose()}>
      <DialogContent wide>
        {unit && course && <UnitBody key={unit.id} unit={unit} course={course} tasks={tasks.filter((t) => t.unitId === unit.id)} today={today} onClose={onClose} onOpenTask={onOpenTask} />}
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
  onOpenTask,
}: {
  unit: HomeworkUnit;
  course: HomeworkCourse;
  tasks: HomeworkTaskRow[];
  today: string;
  onClose: () => void;
  onOpenTask: (t: HomeworkTaskRow) => void;
}) {
  const { pending, run } = useAction();
  const [title, setTitle] = useState(unit.title);
  const [description, setDescription] = useState(unit.description ?? "");
  const [status, setStatus] = useState<TaskStatus>(unit.status as TaskStatus);
  const [date, setDate] = useState(unit.completedDate ?? today);
  const [notes, setNotes] = useState(unit.notes ?? "");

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

        {/* Lessons (created by earlier versions; learners only tick them now) */}
        {unit.lessons.length > 0 && (
          <div className="space-y-2 rounded-lg border p-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Lessons</p>
            {unit.lessons.map((l) => (
              <label key={l.id} className="flex cursor-pointer items-center gap-2 text-sm">
                <Checkbox checked={l.isCompleted} onCheckedChange={(v) => void run(() => toggleLessonAction(l.id, v === true), { success: false })} aria-label={`Complete ${l.title}`} />
                <span className={l.isCompleted ? "text-muted-foreground line-through" : ""}>{l.title}</span>
              </label>
            ))}
          </div>
        )}

        {/* Tasks */}
        <div className="space-y-2 rounded-lg border p-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Homework {tasks.length > 0 && `· ${doneTasks}/${tasks.length} done`}
          </p>
          {tasks.length === 0 && <p className="text-xs text-muted-foreground">No homework from your teacher for this unit.</p>}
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

        <DialogFooter>
          <Button type="submit" loading={pending}>
            Save unit
          </Button>
        </DialogFooter>
      </form>
    </>
  );
}
