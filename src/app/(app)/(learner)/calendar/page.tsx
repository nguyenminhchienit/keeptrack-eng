import Link from "next/link";
import { endOfMonth, endOfWeek, format, parseISO, startOfMonth, startOfWeek } from "date-fns";
import { GraduationCap } from "lucide-react";
import { getLearningContext } from "@/lib/dal/context";
import { DATE_KEY_RE, todayKey } from "@/lib/dates";
import { EmptyState, PageHeader } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { CalendarView, type CalendarViewMode } from "@/components/calendar/calendar-view";
import { loadCalendarRange, loadDayActivity, loadYearMinutes } from "@/features/study/calendar-data";

export const metadata = { title: "Calendar" };

const VIEWS: CalendarViewMode[] = ["day", "week", "month", "year"];

export default async function CalendarPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { user, enrollment, timezone } = await getLearningContext();
  if (!enrollment) {
    return (
      <EmptyState
        icon={GraduationCap}
        title="No English level selected"
        description="Your teacher adds you to a class and its level. Your study calendar will show up here."
        action={
          <Button asChild>
            <Link href="/levels">My levels</Link>
          </Button>
        }
      />
    );
  }
  const today = todayKey(timezone);
  const view: CalendarViewMode = VIEWS.includes(sp.view as CalendarViewMode) ? (sp.view as CalendarViewMode) : "month";
  const anchor = sp.date && DATE_KEY_RE.test(sp.date) && !Number.isNaN(parseISO(sp.date).getTime()) ? sp.date : today;
  const skill = null;
  const a = parseISO(anchor);
  const fmt = (d: Date) => format(d, "yyyy-MM-dd");

  let from = anchor;
  let to = anchor;
  if (view === "week") {
    from = fmt(startOfWeek(a, { weekStartsOn: 1 }));
    to = fmt(endOfWeek(a, { weekStartsOn: 1 }));
  } else if (view === "month") {
    from = fmt(startOfWeek(startOfMonth(a), { weekStartsOn: 1 }));
    to = fmt(endOfWeek(endOfMonth(a), { weekStartsOn: 1 }));
  } else if (view === "year") {
    from = `${a.getFullYear()}-01-01`;
    to = `${a.getFullYear()}-12-31`;
  }

  const [days, yearMinutes, dayActivity] = await Promise.all([
    view === "year" ? Promise.resolve({}) : loadCalendarRange(user.id, enrollment.id, timezone, from, to, skill),
    loadYearMinutes(user.id, enrollment.id, a.getFullYear(), skill),
    view === "day" ? loadDayActivity(user.id, enrollment.id, timezone, anchor) : Promise.resolve(null),
  ]);

  return (
    <>
      <PageHeader title="Calendar" description={`Your ${enrollment.level.name} study activity, attendance, homework deadlines and reviews in one place.`} />
      <CalendarView
        view={view}
        anchor={anchor}
        today={today}
        skill={skill ?? ""}
        days={days}
        yearMinutes={yearMinutes}
        dayActivity={dayActivity}
      />
    </>
  );
}
