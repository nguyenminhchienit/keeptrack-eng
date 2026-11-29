import Link from "next/link";
import { formatDistanceToNow } from "date-fns";
import { ArrowLeft, BookMarked, BookOpen, CalendarCheck, CalendarDays, ClipboardList, Clock, Flame, GraduationCap, Repeat, Sheet, Trophy, type LucideIcon } from "lucide-react";
import { requireTeacher } from "@/lib/dal/context";
import { loadMemberProgress } from "@/features/classrooms/queries";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge, EmptyState, StatCard } from "@/components/ui/misc";
import { Avatar } from "@/components/ui/primitives";
import { CountUp } from "@/components/ui/count-up";
import { YearHeatmap } from "@/components/dashboard/heatmap";
import { WeeklyHoursChart } from "@/components/dashboard/charts";
import { CellGrid, Legend } from "@/components/keep-track/cell-grid";
import type { SectionType } from "@/lib/constants";

export const metadata = { title: "Learner progress" };

const SECTION_ICON: Record<SectionType, LucideIcon> = {
  HOURS: Clock,
  ATTENDANCE: CalendarCheck,
  UNITS: ClipboardList,
  BOOKS: BookOpen,
  SPACED_REPETITION: Repeat,
  CHECKLIST: Sheet,
};
const ACTIVITY_ICON: Record<string, LucideIcon> = { review: BookMarked, hour: Clock, unit: ClipboardList, book: BookOpen, attendance: CalendarCheck };
const DONE_LEGEND = [
  { label: "Done", className: "bg-cell-done border-cell-done" },
  { label: "Not yet", className: "bg-cell" },
];

export default async function MemberProgressPage({ params }: { params: Promise<{ id: string; userId: string }> }) {
  const user = await requireTeacher();
  const { id, userId } = await params;
  const { classroom, member, enrollment, dashboard: d, sheet } = await loadMemberProgress(user, id, userId);
  const name = member.profile?.fullName ?? member.email;

  return (
    <div className="space-y-8">
      <div className="animate-rise">
        <Link href={`/classes/${classroom.id}`} className="mb-5 inline-flex items-center gap-1.5 text-[13px] text-muted-foreground transition-colors hover:text-foreground">
          <ArrowLeft className="size-3.5" /> {classroom.name}
        </Link>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-4">
            <Avatar name={name} src={member.profile?.avatarUrl} className="size-14 text-base" />
            <div className="min-w-0">
              <h1 className="truncate text-[28px] font-semibold leading-tight tracking-[-0.03em] sm:text-[34px]">{name}</h1>
              <p className="truncate text-[13px] text-muted-foreground">
                {member.email} · {member.lastActiveAt ? `active ${formatDistanceToNow(member.lastActiveAt, { addSuffix: true })}` : "never signed in"}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge variant="ink">{classroom.level.code}</Badge>
            {enrollment?.status === "COMPLETED" && <Badge variant="success">Level completed</Badge>}
            {!member.isActive && <Badge variant="destructive">Deactivated</Badge>}
            <Badge variant="outline">Read-only</Badge>
          </div>
        </div>
      </div>

      {!enrollment || !d || !sheet ? (
        <EmptyState icon={GraduationCap} title="No progress yet" description={`${name} has no ${classroom.level.name} records yet.`} />
      ) : (
        <>
          {/* Progress overview */}
          <section className="animate-rise overflow-hidden rounded-3xl border bg-card shadow-soft [animation-delay:80ms]">
            <div className="grid lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
              <div className="kt-dots border-b p-6 sm:p-8 lg:border-b-0 lg:border-r">
                <p className="text-[13px] text-muted-foreground">Keep-Track Sheet</p>
                <p className="mt-3 text-[80px] font-semibold leading-[0.85] tracking-[-0.06em] sm:text-[96px]">
                  <CountUp value={d.progress.overallPercent} duration={1200} />
                  <span className="text-[0.45em] text-muted-foreground">%</span>
                </p>
                <p className="mt-4 text-[15px] text-muted-foreground">
                  <span className="font-medium text-foreground">{d.progress.completedCells}</span> of {d.progress.totalCells} cells completed
                </p>
              </div>
              <ul className="kt-stagger divide-y">
                {d.progress.sections.map((sec) => {
                  const Icon = SECTION_ICON[sec.type] ?? Sheet;
                  return (
                    <li key={sec.id} className="flex items-center gap-4 px-6 py-3.5 sm:px-8">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl border bg-background">
                        <Icon className="size-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-3">
                          <p className="truncate text-sm font-medium">{sec.title}</p>
                          <p className="shrink-0 text-sm tabular-nums">
                            {sec.completed}
                            <span className="text-muted-foreground">/{sec.total}</span>
                          </p>
                        </div>
                        <div className="mt-2 h-1 overflow-hidden rounded-full bg-foreground/[0.07]">
                          <div className="h-full origin-left animate-[kt-grow-x_1s_cubic-bezier(0.22,1,0.36,1)_both] rounded-full bg-foreground [animation-delay:300ms]" style={{ width: `${sec.percent}%` }} />
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          </section>

          <section className="kt-stagger grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard label="Study hours" value={Math.round(d.stats.totalMinutes / 60)} suffix="h" hint="Ticked on the sheet" icon={Clock} />
            <StatCard label="Study days" value={d.stats.studyDays} hint="Days with study or a check-in" icon={CalendarDays} />
            <StatCard label="Current streak" value={d.stats.currentStreak} suffix="d" hint="Days in a row" icon={Flame} />
            <StatCard label="Longest streak" value={d.stats.longestStreak} suffix="d" hint="Personal best" icon={Trophy} />
          </section>

          <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
            <Card className="animate-rise">
              <CardHeader>
                <CardTitle>Activity</CardTitle>
                <CardDescription>Study time per day over the last year</CardDescription>
              </CardHeader>
              <CardContent>
                <YearHeatmap days={d.heat} />
              </CardContent>
            </Card>
            <Card className="animate-rise">
              <CardHeader>
                <CardTitle>Weekly study hours</CardTitle>
                <CardDescription>Last 12 weeks</CardDescription>
              </CardHeader>
              <CardContent>
                <WeeklyHoursChart data={d.weeks} />
              </CardContent>
            </Card>
          </div>

          {/* The learner's sheet, exactly as they see it, but read-only */}
          <section>
            <div className="mb-4 flex items-end justify-between gap-3">
              <div>
                <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">Read-only</p>
                <h2 className="mt-1 text-xl font-semibold tracking-[-0.025em]">{name.split(" ").pop()}&apos;s Keep-Track Sheet</h2>
              </div>
            </div>
            <div className="grid gap-4 xl:grid-cols-2">
              {sheet.sections.map((s, i) => (
                <div key={s.id} className={s.type === "HOURS" || s.type === "UNITS" || s.cellCount > 60 ? "xl:col-span-2" : undefined}>
                  <section className="rounded-3xl border bg-card p-5 shadow-soft sm:p-7">
                    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">Part {i + 1}</p>
                        <h3 className="mt-1 text-lg font-semibold tracking-[-0.02em]">{s.title}</h3>
                      </div>
                      <p className="text-2xl font-semibold leading-none tracking-[-0.04em] tabular-nums">
                        {s.completed}
                        <span className="text-sm font-normal tracking-normal text-muted-foreground"> / {s.cellCount}</span>
                      </p>
                    </div>
                    <CellGrid section={s} handlers={{ readOnly: true }} />
                    <div className="mt-4">
                      <Legend items={DONE_LEGEND} />
                    </div>
                  </section>
                </div>
              ))}
            </div>
          </section>

          <Card className="animate-rise">
            <CardHeader>
              <CardTitle>Recent activity</CardTitle>
            </CardHeader>
            <CardContent>
              {d.recent.length ? (
                <ul className="space-y-1">
                  {d.recent.map((a) => {
                    const Icon = ACTIVITY_ICON[a.kind] ?? Clock;
                    return (
                      <li key={a.id} className="-mx-2 flex items-center gap-3 rounded-xl px-2 py-2">
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-full border bg-background">
                          <Icon className="size-3.5" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">{a.title}</p>
                          <p className="truncate text-xs text-muted-foreground">{a.detail}</p>
                        </div>
                        <span className="shrink-0 text-[11px] text-muted-foreground">{formatDistanceToNow(new Date(a.at), { addSuffix: true })}</span>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="py-8 text-center text-sm text-muted-foreground">No activity yet.</p>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
