"use client";

import { useEffect, useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { addDays, addMonths, endOfMonth, endOfWeek, format, parseISO, startOfMonth, startOfWeek } from "date-fns";
import { CalendarCheck, ChevronLeft, ChevronRight, Pencil, Sheet, Star, Trash2, UserCheck, UserX, Clock3, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Badge, EmptyState, Field, StatCard, Table, TBody, TD, TH, THead, TR, type BadgeVariant } from "@/components/ui/misc";
import { Progress } from "@/components/ui/primitives";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAction } from "@/hooks/use-action";
import { ATTENDANCE_LABELS, ATTENDANCE_STATUSES, type AttendanceStatus } from "@/lib/constants";
import { formatDateKey } from "@/lib/dates";
import { cn, percent } from "@/lib/utils";
import { clearAttendanceAction, saveAttendanceAction } from "@/features/tracking/actions";
import { setPrimaryClassAction } from "@/features/attendance/actions";

export interface AttendanceRecordRow {
  id: string;
  sessionNumber: number;
  date: string;
  status: string;
  notes: string | null;
}
export interface ClassRow {
  id: string;
  name: string;
  teacher: string | null;
  schedule: string | null;
  totalSessions: number;
  isPrimary: boolean;
  records: AttendanceRecordRow[];
}

const STATUS_VARIANT: Record<string, BadgeVariant> = { PRESENT: "success", LATE: "warning", ABSENT: "destructive", EXCUSED: "sky" };
const STATUS_CELL: Record<string, string> = {
  PRESENT: "bg-cell-done text-primary-foreground border-cell-done",
  LATE: "bg-warning/25 text-[oklch(0.45_0.11_70)] border-warning/60 dark:text-warning",
  ABSENT: "bg-destructive/12 text-destructive border-destructive/40",
  EXCUSED: "bg-sky/15 text-sky border-sky/40",
};

function RecordDialog({
  classGroup,
  sessionNumber,
  record,
  today,
  onClose,
}: {
  classGroup: ClassRow;
  sessionNumber: number | null;
  record: AttendanceRecordRow | null;
  today: string;
  onClose: () => void;
}) {
  const { pending, run } = useAction();
  const [status, setStatus] = useState<AttendanceStatus>("PRESENT");
  const [date, setDate] = useState(today);
  const [notes, setNotes] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);
  useEffect(() => {
    if (sessionNumber === null) return;
    setStatus((record?.status as AttendanceStatus) ?? "PRESENT");
    setDate(record?.date ?? today);
    setNotes(record?.notes ?? "");
    setConfirmClear(false);
  }, [sessionNumber, record, today]);
  return (
    <Dialog open={sessionNumber !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            Session {sessionNumber} · {classGroup.name}
          </DialogTitle>
          <DialogDescription>
            Session {sessionNumber} of {classGroup.totalSessions}
            {classGroup.isPrimary ? " — shown on your Keep-Track Sheet." : "."}
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (sessionNumber === null) return;
            void run(() => saveAttendanceAction({ classGroupId: classGroup.id, sessionNumber, status, date, notes }), { onSuccess: onClose });
          }}
        >
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {ATTENDANCE_STATUSES.map((s) => (
              <button
                type="button"
                key={s}
                onClick={() => setStatus(s)}
                className={cn("cursor-pointer rounded-lg border px-3 py-2 text-sm font-medium transition", status === s ? "border-primary bg-primary/10 text-primary" : "hover:bg-accent")}
              >
                {ATTENDANCE_LABELS[s]}
              </button>
            ))}
          </div>
          <Field label="Date" htmlFor="r-date">
            <Input id="r-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          </Field>
          <Field label="Notes" htmlFor="r-notes">
            <Textarea id="r-notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Topic covered, reason for absence…" maxLength={1000} />
          </Field>
          <DialogFooter className="sm:justify-between">
            {record ? (
              confirmClear ? (
                <span className="flex gap-2">
                  <Button
                    type="button"
                    variant="destructive"
                    loading={pending}
                    onClick={() => sessionNumber !== null && void run(() => clearAttendanceAction({ classGroupId: classGroup.id, sessionNumber }), { onSuccess: onClose })}
                  >
                    Confirm clear
                  </Button>
                  <Button type="button" variant="ghost" onClick={() => setConfirmClear(false)}>
                    Cancel
                  </Button>
                </span>
              ) : (
                <Button type="button" variant="ghost" className="text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={() => setConfirmClear(true)}>
                  <Trash2 /> Clear record
                </Button>
              )
            ) : (
              <span />
            )}
            <Button type="submit" loading={pending}>
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function AttendanceMonth({ records, today, onPick }: { records: AttendanceRecordRow[]; today: string; onPick: (r: AttendanceRecordRow) => void }) {
  const latest = records.length ? [...records].sort((a, b) => b.date.localeCompare(a.date))[0]!.date : today;
  const [month, setMonth] = useState(() => startOfMonth(parseISO(latest)));
  const byDate = useMemo(() => {
    const m = new Map<string, AttendanceRecordRow[]>();
    for (const r of records) m.set(r.date, [...(m.get(r.date) ?? []), r]);
    return m;
  }, [records]);
  const cells = [];
  for (let d = startOfWeek(month, { weekStartsOn: 1 }); d <= endOfWeek(endOfMonth(month), { weekStartsOn: 1 }); d = addDays(d, 1)) {
    const k = format(d, "yyyy-MM-dd");
    const recs = byDate.get(k) ?? [];
    const inMonth = d.getMonth() === month.getMonth();
    cells.push(
      <button
        key={k}
        type="button"
        disabled={!recs.length}
        onClick={() => recs[0] && onPick(recs[0])}
        title={recs.map((r) => `Session ${r.sessionNumber}: ${ATTENDANCE_LABELS[r.status as AttendanceStatus]}`).join(", ") || undefined}
        className={cn(
          "flex aspect-square items-center justify-center rounded-md border text-[11px] tabular-nums",
          !inMonth && "opacity-30",
          recs.length ? cn("cursor-pointer", STATUS_CELL[recs[0]!.status]) : "border-transparent text-muted-foreground",
          k === today && !recs.length && "border-primary/50",
        )}
      >
        {d.getDate()}
      </button>,
    );
  }
  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <Button size="icon-sm" variant="ghost" onClick={() => setMonth((m) => addMonths(m, -1))} aria-label="Previous month">
          <ChevronLeft />
        </Button>
        <p className="text-sm font-medium">{format(month, "MMMM yyyy")}</p>
        <Button size="icon-sm" variant="ghost" onClick={() => setMonth((m) => addMonths(m, 1))} aria-label="Next month">
          <ChevronRight />
        </Button>
      </div>
      <div className="mb-1 grid grid-cols-7 gap-1 text-center text-[10px] text-muted-foreground">
        {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
          <span key={i}>{d}</span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">{cells}</div>
    </div>
  );
}

export function AttendanceView({ classes, activeId, today, sheetCells }: { classes: ClassRow[]; activeId: string; today: string; sheetCells: number | null }) {
  const router = useRouter();
  const pathname = usePathname();
  const { run } = useAction();
  const active = classes.find((c) => c.id === activeId) ?? classes[0]!;
  const [session, setSession] = useState<number | null>(null);

  const bySession = useMemo(() => new Map(active.records.map((r) => [r.sessionNumber, r])), [active.records]);
  const counts = { PRESENT: 0, ABSENT: 0, LATE: 0, EXCUSED: 0 } as Record<AttendanceStatus, number>;
  for (const r of active.records) counts[r.status as AttendanceStatus] = (counts[r.status as AttendanceStatus] ?? 0) + 1;
  const recorded = active.records.length;
  const attended = counts.PRESENT + counts.LATE;
  const history = [...active.records].sort((a, b) => b.date.localeCompare(a.date) || b.sessionNumber - a.sessionNumber);
  const nextEmpty = Array.from({ length: active.totalSessions }, (_, i) => i + 1).find((n) => !bySession.has(n)) ?? null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {classes.map((c) => (
          <button
            key={c.id}
            onClick={() => router.replace(`${pathname}?class=${c.id}`, { scroll: false })}
            className={cn(
              "flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-medium transition",
              c.id === active.id ? "border-primary bg-primary/10 text-primary" : "bg-card hover:bg-accent",
            )}
          >
            {c.isPrimary && <Sheet className="size-3.5" aria-label="Shown on Keep-Track Sheet" />}
            {c.name}
          </button>
        ))}
        <span className="text-xs text-muted-foreground">Classes are created by your teacher.</span>
      </div>

      <div className="flex flex-col gap-3 rounded-xl border bg-card p-4 sm:flex-row sm:items-center">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold">{active.name}</h2>
            {active.isPrimary && (
              <Badge variant="default">
                <Sheet /> On Keep-Track Sheet
              </Badge>
            )}
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {[active.teacher && `Teacher: ${active.teacher}`, active.schedule, `${active.totalSessions} sessions`].filter(Boolean).join(" · ")}
          </p>
          {active.isPrimary && sheetCells && (
            <p className="mt-1 text-xs text-muted-foreground">This class fills the {sheetCells} numbered &quot;Days of attendance&quot; cells on your sheet, so its session count stays at {sheetCells}.</p>
          )}
        </div>
        <div className="flex gap-2">
          {nextEmpty && (
            <Button size="sm" onClick={() => setSession(nextEmpty)}>
              <CalendarCheck /> Mark session {nextEmpty}
            </Button>
          )}
          {!active.isPrimary && (
            <Button size="sm" variant="outline" onClick={() => void run(() => setPrimaryClassAction(active.id))}>
              <Star /> Show on Keep-Track Sheet
            </Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <StatCard label="Attendance rate" value={`${percent(attended, recorded)}%`} hint={`${attended} of ${recorded} recorded sessions`} icon={UserCheck} />
        <StatCard label="Present" value={counts.PRESENT} icon={UserCheck} accent="success" />
        <StatCard label="Late" value={counts.LATE} icon={Clock3} accent="warning" />
        <StatCard label="Absent" value={counts.ABSENT} icon={UserX} accent="violet" />
        <StatCard label="Excused" value={counts.EXCUSED} icon={ShieldCheck} accent="sky" />
      </div>

      <div className="rounded-xl border bg-card p-4">
        <div className="mb-2 flex items-center justify-between text-xs">
          <span className="font-medium">
            Course progress: {attended}/{active.totalSessions} sessions attended
          </span>
          <span className="text-muted-foreground">
            {recorded}/{active.totalSessions} recorded · {percent(attended, active.totalSessions)}%
          </span>
        </div>
        <Progress value={percent(attended, active.totalSessions)} className="h-1.5" />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <div className="rounded-xl border bg-card p-4">
          <h3 className="mb-3 text-sm font-semibold">Sessions</h3>
          <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-12">
            {Array.from({ length: active.totalSessions }, (_, i) => i + 1).map((n) => {
              const r = bySession.get(n);
              return (
                <button
                  key={n}
                  type="button"
                  onClick={() => setSession(n)}
                  title={r ? `Session ${n}: ${ATTENDANCE_LABELS[r.status as AttendanceStatus]} on ${formatDateKey(r.date)}` : `Session ${n}: not recorded`}
                  className={cn(
                    "flex aspect-square cursor-pointer items-center justify-center rounded-md border text-[11px] font-semibold tabular-nums transition",
                    r ? STATUS_CELL[r.status] : "bg-cell text-muted-foreground hover:border-primary/50 hover:text-foreground",
                  )}
                >
                  {n}
                </button>
              );
            })}
          </div>
          <div className="mt-3 flex flex-wrap gap-3 text-[11px] text-muted-foreground">
            {ATTENDANCE_STATUSES.map((s) => (
              <span key={s} className="flex items-center gap-1.5">
                <span className={cn("size-2.5 rounded-sm border", STATUS_CELL[s])} /> {ATTENDANCE_LABELS[s]}
              </span>
            ))}
          </div>
        </div>
        <div className="rounded-xl border bg-card p-4">
          <h3 className="mb-3 text-sm font-semibold">Attendance calendar</h3>
          <AttendanceMonth key={active.id} records={active.records} today={today} onPick={(r) => setSession(r.sessionNumber)} />
        </div>
      </div>

      <div className="rounded-xl border bg-card">
        <div className="border-b px-4 py-3">
          <h3 className="text-sm font-semibold">History</h3>
        </div>
        {history.length === 0 ? (
          <div className="p-4">
            <EmptyState icon={CalendarCheck} title="No attendance recorded yet" description="Click a numbered session above to record whether you attended." />
          </div>
        ) : (
          <Table>
            <THead>
              <TR>
                <TH>Session</TH>
                <TH>Date</TH>
                <TH>Status</TH>
                <TH className="hidden sm:table-cell">Notes</TH>
                <TH className="text-right">Actions</TH>
              </TR>
            </THead>
            <TBody>
              {history.map((r) => (
                <TR key={r.id}>
                  <TD className="font-medium tabular-nums">#{r.sessionNumber}</TD>
                  <TD className="whitespace-nowrap">
                    <span className="sm:hidden">{formatDateKey(r.date, "MMM d")}</span>
                    <span className="hidden sm:inline">{formatDateKey(r.date, "EEE, MMM d, yyyy")}</span>
                  </TD>
                  <TD>
                    <Badge variant={STATUS_VARIANT[r.status] ?? "outline"}>{ATTENDANCE_LABELS[r.status as AttendanceStatus] ?? r.status}</Badge>
                  </TD>
                  <TD className="hidden max-w-xs truncate text-muted-foreground sm:table-cell">{r.notes ?? "—"}</TD>
                  <TD className="text-right">
                    <Button size="sm" variant="ghost" onClick={() => setSession(r.sessionNumber)} aria-label={`Edit session ${r.sessionNumber}`}>
                      <Pencil /> <span className="hidden sm:inline">Edit</span>
                    </Button>
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </div>

      <RecordDialog classGroup={active} sessionNumber={session} record={session ? bySession.get(session) ?? null : null} today={today} onClose={() => setSession(null)} />
    </div>
  );
}
