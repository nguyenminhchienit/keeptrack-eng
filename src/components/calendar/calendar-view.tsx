"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { addDays, addMonths, addYears, endOfMonth, endOfWeek, format, parseISO, startOfMonth, startOfWeek } from "date-fns";
import { BookMarked, CalendarCheck, ChevronLeft, ChevronRight, ClipboardList, Repeat } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/misc";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/primitives";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { formatDateKey } from "@/lib/dates";
import { cn, formatMinutes } from "@/lib/utils";
import { toast } from "sonner";
import { getDayActivityAction } from "@/features/study/actions";
import type { DayActivity, DaySummary } from "@/features/study/calendar-data";
import { DayActivityView } from "./day-activity";
import { HEAT_CLASSES, YearHeatmap, heatLevel } from "./heatmap";

export type CalendarViewMode = "day" | "week" | "month" | "year";

const ATT_DOT: Record<string, string> = { PRESENT: "bg-success", LATE: "bg-warning", ABSENT: "bg-destructive", EXCUSED: "bg-sky" };
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const key = (d: Date) => format(d, "yyyy-MM-dd");

function Indicators({ d, compact }: { d?: DaySummary; compact?: boolean }) {
  if (!d) return null;
  return (
    <div className={cn("flex flex-wrap items-center gap-1", compact && "gap-0.5")}>
      {d.attendance.map((s, i) => (
        <span key={i} title={`Attendance: ${s.toLowerCase()}`} className={cn("size-1.5 rounded-full", ATT_DOT[s] ?? "bg-muted-foreground")} />
      ))}
      {d.hours > 0 && (
        <span title={`${d.hours} hour cell(s) completed`} className="rounded bg-cell-done px-1 text-[9px] font-semibold leading-4 text-primary-foreground">
          {d.hours}h
        </span>
      )}
      {d.tasksDue > 0 && <ClipboardList className="size-3 text-violet" aria-label={`${d.tasksDue} homework due`} />}
      {d.reviews > 0 && <BookMarked className="size-3 text-sky" aria-label={`${d.reviews} vocabulary reviews`} />}
      {(d.srDue > 0 || d.srDone > 0) && <Repeat className={cn("size-3", d.srDue ? "text-warning" : "text-success")} aria-label="Spaced repetition" />}
    </div>
  );
}

function DayTile({ date, d, inMonth, today, onClick, tall }: { date: string; d?: DaySummary; inMonth: boolean; today: string; onClick: () => void; tall?: boolean }) {
  const minutes = d?.minutes ?? 0;
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "group flex min-w-0 cursor-pointer flex-col gap-1.5 rounded-xl border p-1.5 text-left transition duration-200 hover:-translate-y-px hover:border-foreground/30 hover:shadow-soft sm:p-2.5",
        tall ? "min-h-36" : "min-h-16 sm:min-h-24",
        !inMonth && "opacity-40",
        date === today && "border-primary ring-1 ring-primary/30",
      )}
    >
      <div className="flex items-center justify-between gap-1">
        <span className={cn("text-xs font-semibold tabular-nums", date === today && "text-primary")}>{Number(date.slice(8))}</span>
        {minutes > 0 && <span className={cn("hidden size-2 rounded-full sm:block", HEAT_CLASSES[heatLevel(minutes)])} />}
      </div>
      <Indicators d={d} compact />
    </button>
  );
}

export function CalendarView({
  view,
  anchor,
  today,
  skill,
  days,
  yearMinutes,
  dayActivity,
}: {
  view: CalendarViewMode;
  anchor: string;
  today: string;
  skill: string;
  days: Record<string, DaySummary>;
  yearMinutes: Record<string, number>;
  dayActivity: DayActivity | null;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const anchorDate = parseISO(anchor);

  const [selected, setSelected] = useState<string | null>(null);
  const [activity, setActivity] = useState<DayActivity | null>(null);
  const [loading, setLoading] = useState(false);

  const navigate = (next: { view?: CalendarViewMode; date?: string; skill?: string }) => {
    const p = new URLSearchParams();
    p.set("view", next.view ?? view);
    p.set("date", next.date ?? anchor);
    const sk = next.skill ?? skill;
    if (sk) p.set("skill", sk);
    router.push(`${pathname}?${p.toString()}`, { scroll: false });
  };

  const shift = (dir: 1 | -1) => {
    const d = view === "day" ? addDays(anchorDate, dir) : view === "week" ? addDays(anchorDate, 7 * dir) : view === "month" ? addMonths(anchorDate, dir) : addYears(anchorDate, dir);
    navigate({ date: key(d) });
  };

  const loadDay = useCallback(async (date: string) => {
    setLoading(true);
    const res = await getDayActivityAction(date);
    setLoading(false);
    if (res.ok && res.data) setActivity(res.data);
    else if (!res.ok) toast.error(res.error);
  }, []);

  useEffect(() => {
    if (selected) void loadDay(selected);
    else setActivity(null);
  }, [selected, loadDay]);

  const openDay = (date: string) => setSelected(date);

  const title =
    view === "day"
      ? formatDateKey(anchor, "EEEE, MMMM d, yyyy")
      : view === "week"
        ? `${format(startOfWeek(anchorDate, { weekStartsOn: 1 }), "MMM d")} – ${format(endOfWeek(anchorDate, { weekStartsOn: 1 }), "MMM d, yyyy")}`
        : view === "month"
          ? format(anchorDate, "MMMM yyyy")
          : format(anchorDate, "yyyy");

  const rangeMinutes = Object.values(days).reduce((a, d) => a + d.minutes, 0);

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-col gap-3 rounded-xl border bg-card p-3 sm:flex-row sm:items-center">
        <div className="flex items-center gap-1">
          <Button size="icon-sm" variant="outline" onClick={() => shift(-1)} aria-label="Previous">
            <ChevronLeft />
          </Button>
          <Button size="icon-sm" variant="outline" onClick={() => shift(1)} aria-label="Next">
            <ChevronRight />
          </Button>
          <Button size="sm" variant="ghost" onClick={() => navigate({ date: today })}>
            Today
          </Button>
          <h2 className="ml-1 truncate text-sm font-semibold sm:text-base">{title}</h2>
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
          {view !== "year" && (
            <span className="text-xs text-muted-foreground">
              {formatMinutes(rangeMinutes)} total
            </span>
          )}
          <Tabs value={view} onValueChange={(v) => navigate({ view: v as CalendarViewMode })}>
            <TabsList>
              {(["day", "week", "month", "year"] as const).map((v) => (
                <TabsTrigger key={v} value={v} className="capitalize">
                  {v}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        </div>
      </div>

      {/* Views */}
      {view === "month" && (
        <div className="rounded-xl border bg-card p-2 sm:p-3">
          <div className="mb-1 grid grid-cols-7 gap-1 text-center text-[10px] font-medium uppercase tracking-wide text-muted-foreground sm:gap-1.5">
            {WEEKDAYS.map((d) => (
              <span key={d}>{d}</span>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
            {(() => {
              const start = startOfWeek(startOfMonth(anchorDate), { weekStartsOn: 1 });
              const end = endOfWeek(endOfMonth(anchorDate), { weekStartsOn: 1 });
              const cells = [];
              for (let d = start; d <= end; d = addDays(d, 1)) {
                const k = key(d);
                cells.push(<DayTile key={k} date={k} d={days[k]} inMonth={d.getMonth() === anchorDate.getMonth()} today={today} onClick={() => openDay(k)} />);
              }
              return cells;
            })()}
          </div>
        </div>
      )}

      {view === "week" && (
        <div className="grid gap-2 rounded-xl border bg-card p-2 sm:grid-cols-7 sm:p-3">
          {Array.from({ length: 7 }, (_, i) => addDays(startOfWeek(anchorDate, { weekStartsOn: 1 }), i)).map((d) => {
            const k = key(d);
            const s = days[k];
            return (
              <button
                key={k}
                type="button"
                onClick={() => openDay(k)}
                className={cn("flex cursor-pointer flex-row items-center gap-3 rounded-lg border p-3 text-left transition hover:bg-accent/40 sm:min-h-44 sm:flex-col sm:items-stretch", k === today && "border-primary ring-1 ring-primary/30")}
              >
                <div className="w-12 shrink-0 sm:w-auto">
                  <p className="text-[10px] font-medium uppercase text-muted-foreground">{format(d, "EEE")}</p>
                  <p className={cn("text-lg font-semibold tabular-nums", k === today && "text-primary")}>{format(d, "d")}</p>
                </div>
                <div className="flex-1 space-y-1.5 text-xs">
                  <p className={cn("font-medium", s?.minutes ? "text-primary" : "text-muted-foreground")}>{s?.minutes ? formatMinutes(s.minutes) : "No study"}</p>
                  {s?.attendance.length ? (
                    <p className="flex items-center gap-1 text-muted-foreground">
                      <CalendarCheck className="size-3" /> {s.attendance.map((a) => a.toLowerCase()).join(", ")}
                    </p>
                  ) : null}
                  {s?.tasksDue ? <p className="text-violet">{s.tasksDue} homework due</p> : null}
                  {s?.reviews ? <p className="text-sky">{s.reviews} word reviews</p> : null}
                  {s?.srDue ? <p className="text-[oklch(0.55_0.13_70)] dark:text-warning">{s.srDue} SR due</p> : null}
                  <Indicators d={s} />
                </div>
              </button>
            );
          })}
        </div>
      )}

      {view === "day" && dayActivity && (
        <div className="rounded-xl border bg-card p-4 sm:p-5">
          <DayActivityView activity={dayActivity} />
        </div>
      )}

      {view === "year" && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 12 }, (_, m) => new Date(anchorDate.getFullYear(), m, 1)).map((monthDate) => {
            const start = startOfWeek(monthDate, { weekStartsOn: 1 });
            const end = endOfWeek(endOfMonth(monthDate), { weekStartsOn: 1 });
            let total = 0;
            const cells = [];
            for (let d = start; d <= end; d = addDays(d, 1)) {
              const k = key(d);
              const inMonth = d.getMonth() === monthDate.getMonth();
              const m = inMonth ? yearMinutes[k] ?? 0 : 0;
              if (inMonth) total += m;
              cells.push(
                inMonth ? (
                  <button
                    key={k}
                    type="button"
                    onClick={() => openDay(k)}
                    title={`${formatDateKey(k)}: ${m ? formatMinutes(m) : "no study"}`}
                    className={cn("flex aspect-square cursor-pointer items-center justify-center rounded text-[9px] tabular-nums transition hover:ring-1 hover:ring-primary", HEAT_CLASSES[heatLevel(m)], heatLevel(m) >= 3 && "text-white", k === today && "ring-1 ring-foreground/60")}
                  >
                    {d.getDate()}
                  </button>
                ) : (
                  <span key={k} />
                ),
              );
            }
            return (
              <div key={monthDate.getMonth()} className="rounded-xl border bg-card p-3">
                <div className="mb-2 flex items-center justify-between">
                  <button className="cursor-pointer text-sm font-semibold hover:text-primary" onClick={() => navigate({ view: "month", date: key(monthDate) })}>
                    {format(monthDate, "MMMM")}
                  </button>
                  <span className="text-[11px] text-muted-foreground">{total ? formatMinutes(total) : "—"}</span>
                </div>
                <div className="grid grid-cols-7 gap-0.5">{cells}</div>
              </div>
            );
          })}
        </div>
      )}

      {/* Heatmap */}
      <div className="rounded-xl border bg-card p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold">Study activity in {anchorDate.getFullYear()}</h3>
          <span className="text-[11px] text-muted-foreground">Color intensity = minutes studied</span>
        </div>
        <YearHeatmap year={anchorDate.getFullYear()} minutes={yearMinutes} today={today} onSelect={openDay} />
      </div>

      <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <span className="rounded bg-cell-done px-1 text-[9px] font-semibold text-primary-foreground">1h</span> Hour cells completed
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-1.5 rounded-full bg-success" /> Present <span className="size-1.5 rounded-full bg-warning" /> Late <span className="size-1.5 rounded-full bg-destructive" /> Absent
          <span className="size-1.5 rounded-full bg-sky" /> Excused
        </span>
        <span className="flex items-center gap-1.5">
          <ClipboardList className="size-3 text-violet" /> Homework due
        </span>
        <span className="flex items-center gap-1.5">
          <BookMarked className="size-3 text-sky" /> Vocabulary reviews
        </span>
        <span className="flex items-center gap-1.5">
          <Repeat className="size-3 text-warning" /> Spaced repetition
        </span>
      </div>

      <Dialog open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
        <DialogContent wide>
          <DialogHeader>
            <DialogTitle>{selected ? formatDateKey(selected, "EEEE, MMMM d, yyyy") : ""}</DialogTitle>
            <DialogDescription>Everything you did on this day.</DialogDescription>
          </DialogHeader>
          {loading && !activity ? (
            <div className="space-y-3">
              <Skeleton className="h-16" />
              <Skeleton className="h-10" />
              <Skeleton className="h-10" />
            </div>
          ) : activity && activity.date === selected ? (
            <DayActivityView activity={activity} />
          ) : (
            <Skeleton className="h-24" />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
