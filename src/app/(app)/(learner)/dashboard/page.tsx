import Link from "next/link";
import { formatDistanceToNow } from "date-fns";
import {
  ArrowUpRight,
  BookMarked,
  BookOpen,
  CalendarCheck,
  CalendarDays,
  ClipboardList,
  Clock,
  Flame,
  GraduationCap,
  CheckCircle2,
  Circle,
  Repeat,
  School,
  Sheet,
  Trophy,
  type LucideIcon,
} from "lucide-react";
import { getLearningContext } from "@/lib/dal/context";
import { loadDashboard } from "@/features/dashboard/queries";
import { loadLearnerAssignments } from "@/features/assignments/queries";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge, EmptyState, StatCard } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { CountUp } from "@/components/ui/count-up";
import { TodayCard } from "@/components/dashboard/today-card";
import { YearHeatmap } from "@/components/dashboard/heatmap";
import { MonthlyProgressChart, WeeklyHoursChart } from "@/components/dashboard/charts";
import { formatDateKey } from "@/lib/dates";
import type { SectionType } from "@/lib/constants";

export const metadata = { title: "Dashboard" };

const SECTION_ICON: Record<SectionType, LucideIcon> = {
  HOURS: Clock,
  ATTENDANCE: CalendarCheck,
  UNITS: ClipboardList,
  BOOKS: BookOpen,
  SPACED_REPETITION: Repeat,
  CHECKLIST: Sheet,
};

const ACTIVITY_ICON: Record<string, LucideIcon> = {
  review: BookMarked,
  hour: Clock,
  unit: ClipboardList,
  book: BookOpen,
  attendance: CalendarCheck,
};

function greeting(timezone: string) {
  const h = Number(new Intl.DateTimeFormat("en-GB", { timeZone: timezone, hour: "2-digit", hour12: false }).format(new Date()));
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const { user, settings, enrollment, timezone } = await getLearningContext();
  const { welcome } = await searchParams;
  const displayName = user.profile?.fullName ?? "there";

  if (!enrollment) {
    return (
      <EmptyState
        icon={GraduationCap}
        title="You're not in a level yet"
        description="Your teacher adds you to a class, which gives you access to its level."
        action={
          <Button asChild variant="outline">
            <Link href="/levels">See levels</Link>
          </Button>
        }
      />
    );
  }

  const [d, assigned] = await Promise.all([loadDashboard(user.id, enrollment, timezone, settings.dailyTargetMinutes), loadLearnerAssignments(user.id, enrollment.id)]);
  const openAssigned = assigned.filter((a) => !a.done).length;
  const s = d.stats;
  const p = d.progress;

  return (
    <div className="space-y-10">
      {/* Greeting */}
      <header className="flex animate-rise flex-col gap-4 sm:gap-6 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-[13px] text-muted-foreground">{formatDateKey(d.today, "EEEE, MMMM d")}</p>
          <h1 className="mt-1.5 text-[26px] font-semibold leading-[1.1] tracking-[-0.035em] sm:mt-2 sm:text-[44px] sm:leading-[1.05]">
            {welcome ? "Welcome to KeepTrack," : `${greeting(timezone)},`} <span className="text-muted-foreground">{displayName}.</span>
          </h1>
          <div className="mt-3 flex items-center gap-2 text-[13px] text-muted-foreground">
            <Badge variant="ink">{enrollment.level.code}</Badge>
            {enrollment.level.name !== enrollment.level.code && <span>{enrollment.level.name}</span>}
            {enrollment.status === "COMPLETED" && <Badge variant="success">Completed</Badge>}
          </div>
        </div>
        {d.motivations.length > 0 && (
          <Link href="/sheet#motivations" className="group hidden max-w-sm border-l-2 sm:block border-foreground/80 py-1 pl-4 transition-colors hover:border-foreground">
            <p className="text-[11px] uppercase tracking-[0.16em] text-muted-foreground">Why I&apos;m learning</p>
            <p className="mt-1.5 line-clamp-2 text-[15px] italic leading-snug text-foreground/85">&ldquo;{d.motivations[0]}&rdquo;</p>
          </Link>
        )}
      </header>

      {/* From your teacher */}
      {assigned.length > 0 && (
        <Card className="animate-rise">
          <CardHeader className="flex-row items-start justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2">
                <School className="size-4" /> From your teacher
              </CardTitle>
              <CardDescription>
                {openAssigned ? `${openAssigned} open assignment${openAssigned === 1 ? "" : "s"}` : "All assignments done — nice work"}
              </CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/materials">
                Class materials <ArrowUpRight />
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            <ul className="grid gap-2 md:grid-cols-2">
              {assigned.slice(0, 6).map((a) => {
                const Icon = a.kind === "HOMEWORK" ? ClipboardList : a.kind === "BOOK" ? BookOpen : BookMarked;
                const overdue = !a.done && a.dueDate && a.dueDate < d.today;
                return (
                  <li key={a.id}>
                    <Link href={a.href} className="group flex items-center gap-3 rounded-xl border px-3 py-2.5 transition-colors hover:border-foreground/25 hover:bg-foreground/[0.02]">
                      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-foreground/[0.05]">
                        <Icon className="size-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className={a.done ? "block truncate text-sm text-muted-foreground line-through" : "block truncate text-sm font-medium"}>{a.title}</span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {a.className} · {a.detail}
                          {a.dueDate ? ` · ${overdue ? "overdue since" : "due"} ${formatDateKey(a.dueDate, "MMM d")}` : ""}
                        </span>
                      </span>
                      {a.done ? <CheckCircle2 className="size-4 shrink-0 text-foreground" /> : <Circle className={overdue ? "size-4 shrink-0 text-destructive" : "size-4 shrink-0 text-muted-foreground"} />}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </CardContent>
        </Card>
      )}

      {/* Level progress */}
      <section className="animate-rise overflow-hidden rounded-3xl border bg-card shadow-soft [animation-delay:80ms]">
        <div className="grid lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
          <div className="kt-dots relative flex flex-col justify-between gap-8 border-b p-7 sm:p-9 lg:border-b-0 lg:border-r">
            <div>
              <p className="text-[13px] text-muted-foreground">Keep-Track Sheet</p>
              <p className="mt-3 text-[88px] font-semibold leading-[0.85] tracking-[-0.06em] sm:text-[112px]">
                <CountUp value={p.overallPercent} duration={1400} />
                <span className="text-[0.45em] tracking-[-0.03em] text-muted-foreground">%</span>
              </p>
              <p className="mt-4 text-[15px] text-muted-foreground">
                <span className="font-medium text-foreground">{p.completedCells}</span> of {p.totalCells} cells completed in {enrollment.level.name}
              </p>
            </div>
            <div>
              {/* Segmented bar: one segment per section, width proportional to its cell count. */}
              <div className="flex h-2.5 gap-1">
                {p.sections.map((sec, i) => (
                  <div key={sec.id} className="h-full overflow-hidden rounded-full bg-foreground/[0.08]" style={{ flexGrow: sec.total, flexBasis: 0 }}>
                    <div
                      className="h-full origin-left animate-[kt-grow-x_1.2s_cubic-bezier(0.22,1,0.36,1)_both] rounded-full bg-foreground"
                      style={{ width: `${sec.percent}%`, animationDelay: `${300 + i * 120}ms` }}
                    />
                  </div>
                ))}
              </div>
              <Button asChild size="sm" variant="outline" className="group mt-6">
                <Link href="/sheet">
                  Open my sheet <ArrowUpRight className="transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                </Link>
              </Button>
            </div>
          </div>
          <ul className="kt-stagger divide-y">
            {p.sections.map((sec) => {
              const Icon = SECTION_ICON[sec.type] ?? Sheet;
              return (
                <li key={sec.id}>
                  <Link href={`/sheet#${sec.key}`} className="group flex items-center gap-4 px-7 py-4 transition-colors hover:bg-foreground/[0.025] sm:px-9">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-xl border bg-background transition-transform duration-300 group-hover:scale-110">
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
                        <div className="h-full origin-left animate-[kt-grow-x_1s_cubic-bezier(0.22,1,0.36,1)_both] rounded-full bg-foreground [animation-delay:400ms]" style={{ width: `${sec.percent}%` }} />
                      </div>
                    </div>
                    <ArrowUpRight className="size-4 shrink-0 text-muted-foreground opacity-0 transition-all duration-300 group-hover:opacity-100" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      {/* Key numbers */}
      <section className="kt-stagger grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Study hours" value={Math.round(s.totalMinutes / 60)} suffix="h" hint={`Ticked on your sheet in ${enrollment.level.code}`} icon={Clock} />
        <StatCard label="Study days" value={s.studyDays} hint="Days with study or a check-in" icon={CalendarDays} />
        <StatCard label="Current streak" value={s.currentStreak} suffix="d" hint={s.currentStreak ? "Keep it going" : "Study today to start one"} icon={Flame} />
        <StatCard label="Longest streak" value={s.longestStreak} suffix="d" hint="Personal best" icon={Trophy} />
      </section>

      {/* Today */}
      <Card className="animate-rise">
        <CardHeader>
          <CardTitle>Today</CardTitle>
          <CardDescription>Daily target: {settings.dailyTargetMinutes} minutes</CardDescription>
        </CardHeader>
        <CardContent>
          <TodayCard {...d.todayInfo} />
        </CardContent>
      </Card>

      {/* Activity */}
      <Card className="animate-rise">
        <CardHeader>
          <CardTitle>Activity</CardTitle>
          <CardDescription className="hidden sm:block">Study time per day over the last year</CardDescription>
        </CardHeader>
        <CardContent>
          <YearHeatmap days={d.heat} />
        </CardContent>
      </Card>

      <div className="kt-stagger hidden gap-4 md:grid lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Weekly study hours</CardTitle>
            <CardDescription>Last 12 weeks</CardDescription>
          </CardHeader>
          <CardContent>
            <WeeklyHoursChart data={d.weeks} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Sheet progress</CardTitle>
            <CardDescription>Cumulative completion, last 6 months</CardDescription>
          </CardHeader>
          <CardContent>
            <MonthlyProgressChart data={d.monthly} />
          </CardContent>
        </Card>
      </div>

      <div className="kt-stagger grid gap-4 lg:grid-cols-2">
        <Card className="hidden md:block">
          <CardHeader>
            <CardTitle>Recent</CardTitle>
          </CardHeader>
          <CardContent>
            {d.recent.length ? (
              <ul className="space-y-1">
                {d.recent.map((a) => {
                  const Icon = ACTIVITY_ICON[a.kind] ?? Clock;
                  return (
                    <li key={a.id} className="-mx-2 flex items-center gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-foreground/[0.03]">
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
              <p className="py-10 text-center text-sm text-muted-foreground">Your activity will appear here.</p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Coming up</CardTitle>
            <CardDescription className="hidden sm:block">Homework and reviews in the next 7 days</CardDescription>
          </CardHeader>
          <CardContent>
            {d.upcoming.length ? (
              <ul className="space-y-1">
                {d.upcoming.map((u) => (
                  <li key={u.id}>
                    <Link href={u.href} className="group -mx-2 flex items-center gap-4 rounded-xl px-2 py-2 transition-colors hover:bg-foreground/[0.03]">
                      <span className="w-11 shrink-0 rounded-xl border bg-background py-1 text-center">
                        <span className="block text-[9px] uppercase tracking-wider text-muted-foreground">{formatDateKey(u.date, "MMM")}</span>
                        <span className="block text-base font-semibold leading-tight tabular-nums">{formatDateKey(u.date, "d")}</span>
                      </span>
                      <span className="min-w-0 flex-1 truncate text-sm">{u.title}</span>
                      <Badge variant="outline">{u.kind}</Badge>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="py-10 text-center text-sm text-muted-foreground">Nothing scheduled this week.</p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
