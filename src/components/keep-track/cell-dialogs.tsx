"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ExternalLink, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, ConfirmDialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Badge, Field, NativeSelect } from "@/components/ui/misc";
import { Switch } from "@/components/ui/primitives";
import { useAction } from "@/hooks/use-action";
import { ATTENDANCE_LABELS, ATTENDANCE_STATUSES, BOOK_STATUSES, BOOK_STATUS_LABELS, TASK_STATUSES, TASK_STATUS_LABELS, type AttendanceStatus, type BookStatus, type TaskStatus } from "@/lib/constants";
import type { SheetCell, SheetSection } from "@/features/tracking/sheet";
import {
  assignSpacedRepetitionColumnAction,
  clearAttendanceAction,
  clearTrackingCellAction,
  saveAttendanceAction,
  saveTrackingCellAction,
  saveUnitAction,
} from "@/features/tracking/actions";
import { assignBookSlotAction, createBookAction, updateBookAction } from "@/features/books/actions";

export interface SheetOptions {
  collections: { id: string; name: string }[];
  libraryBooks: { id: string; title: string; author: string | null }[];
}

interface Props {
  section: SheetSection;
  cell: SheetCell;
  today: string;
  options: SheetOptions;
  onClose: () => void;
}

export function CellDialog({ section, cell, today, options, onClose }: { section: SheetSection | null; cell: SheetCell | null; today: string; options: SheetOptions; onClose: () => void }) {
  const open = !!section && !!cell;
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        {section && cell && (
          <>
            <DialogHeader>
              <div className="flex items-center gap-2">
                <Badge variant={section.type === "SPACED_REPETITION" ? (cell.row === 1 ? "default" : cell.row === 2 ? "violet" : "sky") : "default"}>{cell.label}</Badge>
                <DialogTitle>{section.title}</DialogTitle>
              </div>
              <DialogDescription>{describe(section, cell)}</DialogDescription>
            </DialogHeader>
            {section.type === "HOURS" && <HourForm section={section} cell={cell} today={today} options={options} onClose={onClose} />}
            {section.type === "ATTENDANCE" && <AttendanceForm section={section} cell={cell} today={today} options={options} onClose={onClose} />}
            {section.type === "UNITS" && <UnitForm section={section} cell={cell} today={today} options={options} onClose={onClose} />}
            {section.type === "BOOKS" && <BookForm section={section} cell={cell} today={today} options={options} onClose={onClose} />}
            {section.type === "SPACED_REPETITION" && <SpacedForm section={section} cell={cell} today={today} options={options} onClose={onClose} />}
            {section.type === "CHECKLIST" && <GenericForm section={section} cell={cell} today={today} options={options} onClose={onClose} />}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function describe(section: SheetSection, cell: SheetCell) {
  switch (section.type) {
    case "HOURS":
      return `Hour ${cell.number} of ${section.cellCount} of English self-study.`;
    case "ATTENDANCE":
      return `Class session ${cell.number} of ${section.cellCount}.`;
    case "UNITS":
      return `Homework unit ${cell.number} of ${section.cellCount}.`;
    case "BOOKS":
      return `Book ${cell.number} of ${section.cellCount}.`;
    case "SPACED_REPETITION":
      return `Review ${cell.row} (x${cell.row}) of column ${cell.number}. Intervals: ${section.intervals.map((d) => `${d}d`).join(" → ")}.`;
    default:
      return `Item ${cell.number} of ${section.cellCount}.`;
  }
}

function FooterActions({ onClear, clearLabel = "Clear cell", pending, canClear }: { onClear?: () => Promise<unknown>; clearLabel?: string; pending: boolean; canClear: boolean }) {
  return (
    <DialogFooter className="sm:justify-between">
      {canClear && onClear ? (
        <ConfirmDialog
          trigger={
            <Button type="button" variant="ghost" className="text-destructive hover:bg-destructive/10 hover:text-destructive">
              <Trash2 /> {clearLabel}
            </Button>
          }
          title={`${clearLabel}?`}
          description="This removes the record for this cell. Other cells are not affected."
          confirmLabel="Clear"
          onConfirm={async () => void (await onClear())}
        />
      ) : (
        <span />
      )}
      <Button type="submit" loading={pending}>
        Save
      </Button>
    </DialogFooter>
  );
}

// ── Self-study hour ───────────────────────────────────────
function HourForm({ cell, today, onClose }: Props) {
  const { pending, run } = useAction();
  const [completed, setCompleted] = useState(cell.state === "done" || cell.state === "empty");
  const [date, setDate] = useState(cell.date ?? today);
  const [notes, setNotes] = useState(cell.notes ?? "");
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        void run(() => saveTrackingCellAction({ itemId: cell.itemId, completed, date, notes }), { onSuccess: onClose });
      }}
    >
      <label className="flex items-center justify-between rounded-lg border p-3 text-sm">
        <span>Hour completed</span>
        <Switch checked={completed} onCheckedChange={setCompleted} />
      </label>
      <Field label="Completion date" htmlFor="hour-date" hint="Each completed cell counts as one hour of study on that day.">
        <Input id="hour-date" type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} disabled={!completed} />
      </Field>
      <Field label="Notes" htmlFor="hour-notes">
        <Textarea id="hour-notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="What did you study in this hour?" />
      </Field>
      <FooterActions pending={pending} canClear={cell.state !== "empty"} onClear={() => run(() => clearTrackingCellAction(cell.itemId), { onSuccess: onClose })} />
    </form>
  );
}

// ── Attendance ─────────────────────────────────────────────
function AttendanceForm({ cell, today, onClose }: Props) {
  const { pending, run } = useAction();
  const [status, setStatus] = useState<AttendanceStatus>((cell.meta.status as AttendanceStatus) ?? "PRESENT");
  const [date, setDate] = useState(cell.date ?? today);
  const [notes, setNotes] = useState(cell.notes ?? "");
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        void run(() => saveAttendanceAction({ sessionNumber: cell.position, status, date, notes }), { onSuccess: onClose });
      }}
    >
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {ATTENDANCE_STATUSES.map((s) => (
          <button
            type="button"
            key={s}
            onClick={() => setStatus(s)}
            className={`cursor-pointer rounded-lg border px-3 py-2 text-sm font-medium transition ${status === s ? "border-primary bg-primary/10 text-primary" : "hover:bg-accent"}`}
          >
            {ATTENDANCE_LABELS[s]}
          </button>
        ))}
      </div>
      <Field label="Date" htmlFor="att-date">
        <Input id="att-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
      </Field>
      <Field label="Notes" htmlFor="att-notes">
        <Textarea id="att-notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Topic covered, reason for absence…" />
      </Field>
      <div className="text-xs text-muted-foreground">
        Manage classes and full history in{" "}
        <Link href="/attendance" className="text-primary hover:underline">
          Attendance
        </Link>
        .
      </div>
      <FooterActions pending={pending} canClear={cell.state !== "empty"} clearLabel="Clear record" onClear={() => run(() => clearAttendanceAction({ sessionNumber: cell.position }), { onSuccess: onClose })} />
    </form>
  );
}

// ── RESTA homework unit ───────────────────────────────────
function UnitForm({ cell, today, onClose }: Props) {
  const { pending, run } = useAction();
  const [title, setTitle] = useState(cell.title ?? `Unit ${cell.number}`);
  const [description, setDescription] = useState((cell.meta.description as string) ?? "");
  const [status, setStatus] = useState<TaskStatus>((cell.meta.status as TaskStatus) ?? "TODO");
  const [date, setDate] = useState(cell.date ?? today);
  const [notes, setNotes] = useState(cell.notes ?? "");
  if (!cell.refId) return <p className="text-sm text-muted-foreground">This unit is being prepared. Refresh the page.</p>;
  const tasks = Number(cell.meta.tasks ?? 0);
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        void run(() => saveUnitAction({ unitId: cell.refId!, title, description, status, completedDate: status === "COMPLETED" ? date : null, notes }), { onSuccess: onClose });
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
        <Field label="Unit title" htmlFor="unit-title">
          <Input id="unit-title" value={title} onChange={(e) => setTitle(e.target.value)} required />
        </Field>
        <Field label="Completion date" htmlFor="unit-date">
          <Input id="unit-date" type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} disabled={status !== "COMPLETED"} />
        </Field>
      </div>
      <Field label="Homework details" htmlFor="unit-desc">
        <Textarea id="unit-desc" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Exercises, pages, instructions…" />
      </Field>
      <Field label="Notes" htmlFor="unit-notes">
        <Textarea id="unit-notes" value={notes} onChange={(e) => setNotes(e.target.value)} className="min-h-16" />
      </Field>
      <div className="flex items-center justify-between rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
        <span>
          {tasks ? `${cell.meta.tasksDone}/${tasks} tasks completed` : "No tasks yet"} · {Number(cell.meta.lessons ?? 0)} lessons
        </span>
        <Link href={`/homework?unit=${cell.refId}`} className="inline-flex items-center gap-1 font-medium text-primary hover:underline">
          Manage tasks <ExternalLink className="size-3" />
        </Link>
      </div>
      <FooterActions pending={pending} canClear={false} />
    </form>
  );
}

// ── Book ───────────────────────────────────────────────────
function BookForm({ cell, today, options, onClose }: Props) {
  const { pending, run } = useAction();
  const existing = !!cell.refId;
  const [mode, setMode] = useState<"new" | "library">("new");
  const [libraryId, setLibraryId] = useState(options.libraryBooks[0]?.id ?? "");
  const [title, setTitle] = useState(cell.title ?? "");
  const [author, setAuthor] = useState((cell.meta.author as string) ?? "");
  const [coverUrl, setCoverUrl] = useState((cell.meta.coverUrl as string) ?? "");
  const [status, setStatus] = useState<BookStatus>((cell.meta.status as BookStatus) ?? "READING");
  const [currentPage, setCurrentPage] = useState(String(cell.meta.currentPage ?? 0));
  const [totalPages, setTotalPages] = useState(cell.meta.totalPages ? String(cell.meta.totalPages) : "");
  const [date, setDate] = useState(cell.date ?? today);

  useEffect(() => {
    if (status === "COMPLETED" && totalPages) setCurrentPage(totalPages);
  }, [status, totalPages]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!existing && mode === "library") {
      if (!libraryId) return;
      void run(() => assignBookSlotAction(libraryId, cell.position), { onSuccess: onClose });
      return;
    }
    const payload = {
      title,
      author,
      coverUrl,
      status,
      currentPage: Number(currentPage || 0),
      totalPages: totalPages ? Number(totalPages) : null,
      slotNumber: cell.position,
      completedDate: status === "COMPLETED" ? date : null,
    };
    if (existing) void run(() => updateBookAction(cell.refId!, payload), { onSuccess: onClose });
    else void run(() => createBookAction(payload), { onSuccess: onClose });
  };

  const pct = totalPages ? Math.round((Number(currentPage || 0) / Number(totalPages)) * 100) : null;
  return (
    <form className="space-y-4" onSubmit={submit}>
      {!existing && options.libraryBooks.length > 0 && (
        <div className="grid grid-cols-2 gap-2">
          {(["new", "library"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`cursor-pointer rounded-lg border px-3 py-2 text-sm font-medium ${mode === m ? "border-primary bg-primary/10 text-primary" : "hover:bg-accent"}`}
            >
              {m === "new" ? "Add new book" : "From my library"}
            </button>
          ))}
        </div>
      )}
      {!existing && mode === "library" ? (
        <Field label="Book" htmlFor="lib-book">
          <NativeSelect id="lib-book" value={libraryId} onChange={(e) => setLibraryId(e.target.value)}>
            {options.libraryBooks.map((b) => (
              <option key={b.id} value={b.id}>
                {b.title}
                {b.author ? ` — ${b.author}` : ""}
              </option>
            ))}
          </NativeSelect>
        </Field>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Title" htmlFor="book-title">
              <Input id="book-title" value={title} onChange={(e) => setTitle(e.target.value)} required />
            </Field>
            <Field label="Author" htmlFor="book-author">
              <Input id="book-author" value={author} onChange={(e) => setAuthor(e.target.value)} />
            </Field>
          </div>
          <Field label="Status" htmlFor="book-status">
            <NativeSelect id="book-status" value={status} onChange={(e) => setStatus(e.target.value as BookStatus)}>
              {BOOK_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {BOOK_STATUS_LABELS[s]}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            <Field label="Current page" htmlFor="book-cur">
              <Input id="book-cur" type="number" min={0} value={currentPage} onChange={(e) => setCurrentPage(e.target.value)} />
            </Field>
            <Field label="Total pages" htmlFor="book-total">
              <Input id="book-total" type="number" min={1} value={totalPages} onChange={(e) => setTotalPages(e.target.value)} />
            </Field>
            <Field label="Completed on" htmlFor="book-date" className="col-span-2 sm:col-span-1">
              <Input id="book-date" type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} disabled={status !== "COMPLETED"} />
            </Field>
          </div>
          {pct !== null && <p className="text-xs text-muted-foreground">Reading progress: {Math.min(100, pct)}%</p>}
          <Field label="Cover image URL" htmlFor="book-cover" hint="Upload covers and add descriptions/notes in My Books.">
            <Input id="book-cover" value={coverUrl} onChange={(e) => setCoverUrl(e.target.value)} placeholder="https://…" />
          </Field>
        </>
      )}
      <DialogFooter className="sm:justify-between">
        {existing ? (
          <div className="flex gap-2">
            <Button type="button" variant="ghost" onClick={() => void run(() => assignBookSlotAction(cell.refId!, null), { onSuccess: onClose })}>
              Remove from sheet
            </Button>
            <Button type="button" variant="ghost" asChild>
              <Link href={`/books?book=${cell.refId}`}>Open in My Books</Link>
            </Button>
          </div>
        ) : (
          <span />
        )}
        <Button type="submit" loading={pending}>
          Save
        </Button>
      </DialogFooter>
    </form>
  );
}

// ── Spaced repetition ─────────────────────────────────────
function SpacedForm({ section, cell, today, options, onClose }: Props) {
  const { pending, run } = useAction();
  const [completed, setCompleted] = useState(cell.state === "done");
  const [date, setDate] = useState(cell.date ?? today);
  const [dueDate, setDueDate] = useState(cell.dueDate ?? "");
  const [title, setTitle] = useState(cell.title ?? "");
  const [notes, setNotes] = useState(cell.notes ?? "");
  const [collectionId, setCollectionId] = useState((cell.meta.collectionId as string) ?? "");
  const [learned, setLearned] = useState(today);
  const isFirst = cell.row === 1;
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        void run(
          () =>
            saveTrackingCellAction({
              itemId: cell.itemId,
              completed,
              date: completed ? date : null,
              dueDate: dueDate || null,
              title,
              notes,
              collectionId: collectionId || null,
            }),
          { onSuccess: onClose },
        );
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Learning content" htmlFor="sr-title">
          <Input id="sr-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Unit 3 vocabulary" />
        </Field>
        <Field label="Vocabulary collection" htmlFor="sr-col">
          <NativeSelect id="sr-col" value={collectionId} onChange={(e) => setCollectionId(e.target.value)}>
            <option value="">None</option>
            {options.collections.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </NativeSelect>
        </Field>
      </div>
      {isFirst && (
        <div className="rounded-lg border border-dashed p-3">
          <p className="text-xs font-medium">Schedule this whole column</p>
          <p className="mt-0.5 text-xs text-muted-foreground">Sets the content on x1–x3 and schedules x1 {section.intervals[0]} day(s) after you learned it.</p>
          <div className="mt-2 flex flex-col gap-2 sm:flex-row">
            <Input type="date" value={learned} max={today} onChange={(e) => setLearned(e.target.value)} aria-label="Learned on" />
            <Button
              type="button"
              variant="secondary"
              disabled={!title.trim()}
              onClick={() =>
                void run(() => assignSpacedRepetitionColumnAction({ sectionId: section.id, number: cell.number, title, collectionId: collectionId || null, learnedDate: learned }), {
                  onSuccess: onClose,
                })
              }
            >
              Schedule column {cell.number}
            </Button>
          </div>
        </div>
      )}
      <label className="flex items-center justify-between rounded-lg border p-3 text-sm">
        <span>Review x{cell.row} completed</span>
        <Switch checked={completed} onCheckedChange={setCompleted} />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Review date" htmlFor="sr-date">
          <Input id="sr-date" type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} disabled={!completed} />
        </Field>
        <Field label="Due date" htmlFor="sr-due" hint={cell.row < section.rows ? `Completing schedules x${cell.row + 1} in ${section.intervals[cell.row] ?? 7} day(s).` : undefined}>
          <Input id="sr-due" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
        </Field>
      </div>
      <Field label="Notes" htmlFor="sr-notes">
        <Textarea id="sr-notes" value={notes} onChange={(e) => setNotes(e.target.value)} className="min-h-16" />
      </Field>
      <FooterActions pending={pending} canClear={cell.state !== "empty"} onClear={() => run(() => clearTrackingCellAction(cell.itemId), { onSuccess: onClose })} />
    </form>
  );
}

// ── Custom checklist sections ─────────────────────────────
function GenericForm({ cell, today, onClose }: Props) {
  const { pending, run } = useAction();
  const [completed, setCompleted] = useState(cell.state === "done" || cell.state === "empty");
  const [date, setDate] = useState(cell.date ?? today);
  const [title, setTitle] = useState(cell.title ?? "");
  const [notes, setNotes] = useState(cell.notes ?? "");
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        void run(() => saveTrackingCellAction({ itemId: cell.itemId, completed, date, title, notes }), { onSuccess: onClose });
      }}
    >
      <label className="flex items-center justify-between rounded-lg border p-3 text-sm">
        <span>Completed</span>
        <Switch checked={completed} onCheckedChange={setCompleted} />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Title" htmlFor="g-title">
          <Input id="g-title" value={title} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field label="Date" htmlFor="g-date">
          <Input id="g-date" type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} disabled={!completed} />
        </Field>
      </div>
      <Field label="Notes" htmlFor="g-notes">
        <Textarea id="g-notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
      </Field>
      <FooterActions pending={pending} canClear={cell.state !== "empty"} onClear={() => run(() => clearTrackingCellAction(cell.itemId), { onSuccess: onClose })} />
    </form>
  );
}
