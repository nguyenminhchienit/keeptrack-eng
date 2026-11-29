"use client";

import { useMemo, useState } from "react";
import { addMonths, eachDayOfInterval, endOfMonth, endOfWeek, format, isSameMonth, parseISO, startOfMonth, startOfWeek } from "date-fns";
import { CalendarClock, ChevronLeft, ChevronRight, Paperclip, School } from "lucide-react";
import { Badge, type BadgeVariant } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/primitives";
import { TASK_STATUSES, TASK_STATUS_LABELS, type Priority, type TaskStatus } from "@/lib/constants";
import { formatDateKey } from "@/lib/dates";
import { NativeSelect } from "@/components/ui/misc";
import { cn } from "@/lib/utils";
import type { HomeworkTaskRow } from "@/features/homework/queries";

const STATUS_VARIANT: Record<string, BadgeVariant> = { TODO: "outline", IN_PROGRESS: "default", COMPLETED: "success" };
const PRIORITY_VARIANT: Record<string, BadgeVariant> = { LOW: "secondary", MEDIUM: "sky", HIGH: "destructive" };
const PRIORITY_TEXT: Record<Priority, string> = { LOW: "Low", MEDIUM: "Medium", HIGH: "High" };

export function StatusBadge({ status }: { status: string }) {
  return <Badge variant={STATUS_VARIANT[status] ?? "outline"}>{TASK_STATUS_LABELS[status as TaskStatus] ?? status}</Badge>;
}
/** Marks homework a teacher assigned to the learner's class. */
export function AssignedBadge({ assigned }: { assigned: { className: string; teacher: string } | null }) {
  if (!assigned) return null;
  return (
    <Badge variant="ink" className="max-w-[12rem]" title={`Assigned by ${assigned.teacher}`}>
      <School /> <span className="truncate">{assigned.className}</span>
    </Badge>
  );
}

export function PriorityBadge({ priority }: { priority: string }) {
  return <Badge variant={PRIORITY_VARIANT[priority] ?? "secondary"}>{PRIORITY_TEXT[priority as Priority] ?? priority}</Badge>;
}

function DueLabel({ dueDate, status, today }: { dueDate: string | null; status: string; today: string }) {
  if (!dueDate) return null;
  const overdue = status !== "COMPLETED" && dueDate < today;
  const isToday = dueDate === today;
  return (
    <span className={cn("inline-flex items-center gap-1 text-[11px]", overdue ? "font-medium text-destructive" : isToday ? "font-medium text-[oklch(0.55_0.13_70)] dark:text-warning" : "text-muted-foreground")}>
      <CalendarClock className="size-3" />
      {overdue ? "Overdue · " : isToday ? "Today · " : ""}
      {formatDateKey(dueDate, "MMM d")}
    </span>
  );
}

export interface TaskViewProps {
  tasks: HomeworkTaskRow[];
  today: string;
  unitLabel: (unitId: string | null) => string | null;
  onOpen: (t: HomeworkTaskRow) => void;
  onStatus: (t: HomeworkTaskRow, status: TaskStatus) => void;
}

export function TaskList({ tasks, today, unitLabel, onOpen, onStatus }: TaskViewProps) {
  return (
    <div className="divide-y rounded-xl border bg-card">
      {tasks.map((t) => (
        <div key={t.id} className="flex items-start gap-3 px-3 py-3 sm:px-4">
          <Checkbox
            className="mt-0.5"
            checked={t.status === "COMPLETED"}
            onCheckedChange={(v) => onStatus(t, v === true ? "COMPLETED" : "TODO")}
            aria-label={`Mark ${t.title} completed`}
          />
          <button type="button" onClick={() => onOpen(t)} className="min-w-0 flex-1 cursor-pointer text-left">
            <p className={cn("truncate text-sm font-medium", t.status === "COMPLETED" && "text-muted-foreground line-through")}>{t.title}</p>
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
              <StatusBadge status={t.status} />
              <AssignedBadge assigned={t.assigned} />
              <PriorityBadge priority={t.priority} />
              {unitLabel(t.unitId) && <span className="truncate text-[11px] text-muted-foreground">{unitLabel(t.unitId)}</span>}
              <DueLabel dueDate={t.dueDate} status={t.status} today={today} />
              {t.material && (
                <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                  <Paperclip className="size-3" /> {t.material.title}
                </span>
              )}
            </div>
          </button>
        </div>
      ))}
    </div>
  );
}

export function TaskBoard({ tasks, today, unitLabel, onOpen, onStatus }: TaskViewProps) {
  const [dragId, setDragId] = useState<string | null>(null);
  const [over, setOver] = useState<TaskStatus | null>(null);
  return (
    <div className="grid gap-3 md:grid-cols-3">
      {TASK_STATUSES.map((col) => {
        const items = tasks.filter((t) => t.status === col);
        return (
          <div
            key={col}
            onDragOver={(e) => {
              e.preventDefault();
              setOver(col);
            }}
            onDragLeave={() => setOver((o) => (o === col ? null : o))}
            onDrop={(e) => {
              e.preventDefault();
              const t = tasks.find((x) => x.id === (dragId ?? e.dataTransfer.getData("text/plain")));
              setOver(null);
              setDragId(null);
              if (t && t.status !== col) onStatus(t, col);
            }}
            className={cn("flex min-h-40 flex-col gap-2 rounded-xl border bg-muted/40 p-2.5 transition-colors", over === col && "border-primary bg-primary/5")}
          >
            <div className="flex items-center justify-between px-1">
              <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{TASK_STATUS_LABELS[col]}</span>
              <Badge variant="secondary">{items.length}</Badge>
            </div>
            {items.map((t) => (
              <div
                key={t.id}
                draggable
                onDragStart={(e) => {
                  setDragId(t.id);
                  e.dataTransfer.setData("text/plain", t.id);
                  e.dataTransfer.effectAllowed = "move";
                }}
                onDragEnd={() => setDragId(null)}
                className={cn("cursor-grab rounded-lg border bg-card p-3 shadow-xs active:cursor-grabbing", dragId === t.id && "opacity-50")}
              >
                <button type="button" onClick={() => onOpen(t)} className="w-full cursor-pointer text-left">
                  <p className="text-sm font-medium leading-snug">{t.title}</p>
                  {unitLabel(t.unitId) && <p className="mt-0.5 truncate text-[11px] text-muted-foreground">{unitLabel(t.unitId)}</p>}
                </button>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <AssignedBadge assigned={t.assigned} />
                    <PriorityBadge priority={t.priority} />
                    <DueLabel dueDate={t.dueDate} status={t.status} today={today} />
                  </div>
                  {/* Touch-friendly fallback for drag & drop */}
                  <NativeSelect
                    aria-label="Move task"
                    value={t.status}
                    onChange={(e) => onStatus(t, e.target.value as TaskStatus)}
                    className="h-7 w-auto gap-1 rounded-lg px-2 text-[11px] text-muted-foreground"
                  >
                    {TASK_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {TASK_STATUS_LABELS[s]}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
              </div>
            ))}
            {items.length === 0 && <p className="px-1 py-4 text-center text-xs text-muted-foreground">Drop tasks here</p>}
          </div>
        );
      })}
    </div>
  );
}

export function TaskCalendar({ tasks, today, onOpen, onCreateOn }: { tasks: HomeworkTaskRow[]; today: string; onOpen: (t: HomeworkTaskRow) => void; onCreateOn: (date: string) => void }) {
  const [month, setMonth] = useState(() => startOfMonth(parseISO(today)));
  const days = useMemo(() => eachDayOfInterval({ start: startOfWeek(month, { weekStartsOn: 1 }), end: endOfWeek(endOfMonth(month), { weekStartsOn: 1 }) }), [month]);
  const byDate = useMemo(() => {
    const m = new Map<string, HomeworkTaskRow[]>();
    for (const t of tasks) if (t.dueDate) (m.get(t.dueDate) ?? m.set(t.dueDate, []).get(t.dueDate)!).push(t);
    return m;
  }, [tasks]);
  const noDate = tasks.filter((t) => !t.dueDate).length;
  return (
    <div className="rounded-xl border bg-card p-3 sm:p-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-semibold">{format(month, "MMMM yyyy")}</h3>
        <div className="flex items-center gap-1">
          <Button size="sm" variant="ghost" onClick={() => setMonth(startOfMonth(parseISO(today)))}>
            Today
          </Button>
          <Button size="icon-sm" variant="ghost" aria-label="Previous month" onClick={() => setMonth((m) => addMonths(m, -1))}>
            <ChevronLeft />
          </Button>
          <Button size="icon-sm" variant="ghost" aria-label="Next month" onClick={() => setMonth((m) => addMonths(m, 1))}>
            <ChevronRight />
          </Button>
        </div>
      </div>
      <div className="grid grid-cols-7 gap-px overflow-hidden rounded-lg border bg-border text-xs">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
          <div key={d} className="bg-muted/60 py-1.5 text-center font-medium text-muted-foreground">
            {d}
          </div>
        ))}
        {days.map((d) => {
          const key = format(d, "yyyy-MM-dd");
          const items = byDate.get(key) ?? [];
          return (
            <div
              key={key}
              onClick={() => onCreateOn(key)}
              className={cn("min-h-16 cursor-pointer bg-card p-1 transition hover:bg-accent/50 sm:min-h-24", !isSameMonth(d, month) && "bg-muted/30 text-muted-foreground")}
            >
              <span className={cn("inline-flex size-5 items-center justify-center rounded-full text-[11px]", key === today && "bg-primary font-semibold text-primary-foreground")}>{d.getDate()}</span>
              <div className="mt-0.5 space-y-0.5">
                {items.slice(0, 3).map((t) => (
                  <button
                    type="button"
                    key={t.id}
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpen(t);
                    }}
                    title={t.title}
                    className={cn(
                      "block w-full cursor-pointer truncate rounded px-1 py-0.5 text-left text-[10px] font-medium sm:text-[11px]",
                      t.status === "COMPLETED" ? "bg-success/12 text-success line-through" : t.dueDate! < today ? "bg-destructive/10 text-destructive" : "bg-primary/10 text-primary",
                    )}
                  >
                    {t.title}
                  </button>
                ))}
                {items.length > 3 && <p className="px-1 text-[10px] text-muted-foreground">+{items.length - 3} more</p>}
              </div>
            </div>
          );
        })}
      </div>
      {noDate > 0 && <p className="mt-2 text-xs text-muted-foreground">{noDate} task(s) without a due date are shown in List and Board views.</p>}
    </div>
  );
}
