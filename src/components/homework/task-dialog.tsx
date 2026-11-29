"use client";

import { useEffect, useMemo, useState } from "react";
import { Paperclip, School, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, ConfirmDialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Field, NativeSelect } from "@/components/ui/misc";
import { useAction } from "@/hooks/use-action";
import { formatDateKey } from "@/lib/dates";
import { PRIORITIES, TASK_STATUSES, TASK_STATUS_LABELS, type Priority, type TaskStatus } from "@/lib/constants";
import { createTaskAction, deleteTaskAction, updateTaskAction } from "@/features/homework/actions";
import type { HomeworkCourse, HomeworkTaskRow } from "@/features/homework/queries";

export interface TaskDraft {
  task?: HomeworkTaskRow;
  dueDate?: string;
  unitId?: string;
  status?: TaskStatus;
}

export const PRIORITY_LABELS: Record<Priority, string> = { LOW: "Low", MEDIUM: "Medium", HIGH: "High" };

export function TaskDialog({
  draft,
  onClose,
  courses,
  materials,
}: {
  draft: TaskDraft | null;
  onClose: () => void;
  courses: HomeworkCourse[];
  materials: { id: string; title: string }[];
}) {
  return (
    <Dialog open={!!draft} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>{draft && <TaskForm key={draft.task?.id ?? "new"} draft={draft} onClose={onClose} courses={courses} materials={materials} />}</DialogContent>
    </Dialog>
  );
}

function TaskForm({ draft, onClose, courses, materials }: { draft: TaskDraft; onClose: () => void; courses: HomeworkCourse[]; materials: { id: string; title: string }[] }) {
  const t = draft.task;
  const { pending, run } = useAction();
  const initialUnit = t?.unitId ?? draft.unitId ?? "";
  const initialCourse = courses.find((c) => c.units.some((u) => u.id === initialUnit))?.id ?? "";
  const [title, setTitle] = useState(t?.title ?? "");
  const [description, setDescription] = useState(t?.description ?? "");
  const [status, setStatus] = useState<TaskStatus>((t?.status as TaskStatus) ?? draft.status ?? "TODO");
  const [priority, setPriority] = useState<Priority>((t?.priority as Priority) ?? "MEDIUM");
  const [dueDate, setDueDate] = useState(t?.dueDate ?? draft.dueDate ?? "");
  const [courseId, setCourseId] = useState(initialCourse);
  const [unitId, setUnitId] = useState(initialUnit);
  const [lessonId, setLessonId] = useState(t?.lessonId ?? "");
  const [materialId, setMaterialId] = useState(t?.materialId ?? "");
  // Assigned by a teacher: only the status and the unit link are the learner's to change.
  const locked = !!t?.assigned;

  const units = useMemo(() => courses.find((c) => c.id === courseId)?.units ?? [], [courses, courseId]);
  const lessons = useMemo(() => units.find((u) => u.id === unitId)?.lessons ?? [], [units, unitId]);
  useEffect(() => {
    if (unitId && !units.some((u) => u.id === unitId)) setUnitId("");
  }, [units, unitId]);
  useEffect(() => {
    if (lessonId && !lessons.some((l) => l.id === lessonId)) setLessonId("");
  }, [lessons, lessonId]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const payload = { title, description, status, priority, dueDate, unitId, lessonId, materialId };
    if (t) void run(() => updateTaskAction(t.id, payload), { onSuccess: onClose });
    else void run(() => createTaskAction(payload), { onSuccess: onClose });
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>{locked ? "Homework from your teacher" : t ? "Edit task" : "New homework task"}</DialogTitle>
      </DialogHeader>
      <form className="space-y-4" onSubmit={submit}>
        {locked && t?.assigned ? (
          <div className="space-y-2 rounded-2xl border bg-muted/40 p-4">
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <School className="size-3.5" /> {t.assigned.teacher} · {t.assigned.className}
            </p>
            <p className="font-semibold leading-snug">{t.title}</p>
            {t.description && <p className="whitespace-pre-line text-sm text-muted-foreground">{t.description}</p>}
            <div className="flex flex-wrap gap-x-4 gap-y-1 pt-1 text-xs text-muted-foreground">
              {t.dueDate && <span>Due {formatDateKey(t.dueDate, "MMM d, yyyy")}</span>}
              <span>{PRIORITY_LABELS[t.priority as Priority]} priority</span>
              {t.material?.href && (
                <a href={t.material.href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-foreground underline-offset-2 hover:underline">
                  <Paperclip className="size-3" /> {t.material.title}
                </a>
              )}
            </div>
          </div>
        ) : (
          <>
        <Field label="Title" htmlFor="task-title">
          <Input id="task-title" value={title} onChange={(e) => setTitle(e.target.value)} required autoFocus placeholder="e.g. Workbook page 24, exercises 1–5" />
        </Field>
        <Field label="Description" htmlFor="task-desc">
          <Textarea id="task-desc" value={description} onChange={(e) => setDescription(e.target.value)} className="min-h-16" />
        </Field>
          </>
        )}
        <div className={locked ? "grid gap-4" : "grid grid-cols-2 gap-4 sm:grid-cols-3"}>
          <Field label="Status" htmlFor="task-status">
            <NativeSelect id="task-status" value={status} onChange={(e) => setStatus(e.target.value as TaskStatus)}>
              {TASK_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {TASK_STATUS_LABELS[s]}
                </option>
              ))}
            </NativeSelect>
          </Field>
          {!locked && (
          <>
          <Field label="Priority" htmlFor="task-priority">
            <NativeSelect id="task-priority" value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {PRIORITY_LABELS[p]}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Due date" htmlFor="task-due" className="col-span-2 sm:col-span-1">
            <Input id="task-due" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </Field>
          </>
          )}
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Course" htmlFor="task-course">
            <NativeSelect id="task-course" value={courseId} onChange={(e) => setCourseId(e.target.value)}>
              <option value="">None</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Unit" htmlFor="task-unit">
            <NativeSelect id="task-unit" value={unitId} onChange={(e) => setUnitId(e.target.value)} disabled={!courseId}>
              <option value="">None</option>
              {units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.number}. {u.title}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Lesson" htmlFor="task-lesson">
            <NativeSelect id="task-lesson" value={lessonId} onChange={(e) => setLessonId(e.target.value)} disabled={!unitId || !lessons.length}>
              <option value="">None</option>
              {lessons.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.title}
                </option>
              ))}
            </NativeSelect>
          </Field>
        </div>
        {!locked && (
        <Field label="Learning material" htmlFor="task-material" hint={materials.length ? undefined : "No published materials for this level yet."}>
          <NativeSelect id="task-material" value={materialId} onChange={(e) => setMaterialId(e.target.value)} disabled={!materials.length}>
            <option value="">None</option>
            {materials.map((m) => (
              <option key={m.id} value={m.id}>
                {m.title}
              </option>
            ))}
          </NativeSelect>
        </Field>
        )}
        <DialogFooter className="sm:justify-between">
          {t && !locked ? (
            <ConfirmDialog
              trigger={
                <Button type="button" variant="ghost" className="text-destructive hover:bg-destructive/10 hover:text-destructive">
                  <Trash2 /> Delete
                </Button>
              }
              title="Delete this task?"
              description="This cannot be undone."
              confirmLabel="Delete"
              onConfirm={async () => void (await run(() => deleteTaskAction(t.id), { onSuccess: onClose }))}
            />
          ) : (
            <span />
          )}
          <Button type="submit" loading={pending}>
            {t ? "Save" : "Create task"}
          </Button>
        </DialogFooter>
      </form>
    </>
  );
}
