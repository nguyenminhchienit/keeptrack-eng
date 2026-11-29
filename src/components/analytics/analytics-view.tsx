"use client";

import { toast } from "sonner";
import { BookMarked, BookOpen, CalendarCheck, CalendarDays, ClipboardList, Clock, Flame, GraduationCap, Trophy } from "lucide-react";
import { StatCard } from "@/components/ui/misc";
import { Progress } from "@/components/ui/primitives";
import { formatHours, formatMinutes, percent } from "@/lib/utils";
import { formatDateKey } from "@/lib/dates";
import { AnalyticsFilterBar } from "./filter-bar";
import { ChartCard, LevelComparisonChart, StudyTrendChart, VizStyles, VocabGrowthChart, YearlyTotals } from "./charts";
import { downloadPdfReport } from "./pdf-report";
import type { AnalyticsData } from "@/features/analytics/queries";

function MeterRow({ label, done, total, hint, percentOnly }: { label: string; done: number; total: number; hint?: string; percentOnly?: boolean }) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between text-xs">
        <span className="font-medium">{label}</span>
        <span className="tabular-nums text-muted-foreground">
          {percentOnly ? (
            <span className="font-medium text-foreground">{percent(done, total)}%</span>
          ) : (
            <>
              <span className="font-medium text-foreground">{done}</span>/{total} · {percent(done, total)}%
            </>
          )}
        </span>
      </div>
      <Progress value={percent(done, total)} className="h-1.5" />
      {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function AnalyticsView({ data, userName }: { data: AnalyticsData; userName: string }) {
  const s = data.summary;
  const f = data.filter;
  const scopeLabel = f.scope === "level" ? data.levelName ?? "Current level" : "All levels";

  const exportPdf = async () => {
    try {
      await downloadPdfReport({
        userName,
        scopeLabel,
        from: f.from,
        to: f.to,
        summary: [
          ["Total study time", formatMinutes(s.totalMinutes)],
          ["Average per day", formatMinutes(s.avgDailyMinutes)],
          ["Active days", `${s.activeDays} of ${s.rangeDays}`],
          ["Current / longest streak", `${s.currentStreak} / ${s.longestStreak} days`],
          ["Words added / total", `${s.vocabAdded} / ${s.vocabTotal}`],
          ["Vocabulary reviews", String(s.reviews)],
          ["Homework tasks completed", `${s.tasksCompleted} / ${s.tasksTotal}`],
          ["Units completed", `${s.unitsCompleted} / ${s.unitsTotal}`],
          ["Books completed", String(s.booksCompleted)],
          ["Attendance", s.attendanceRecords ? `${s.attendancePercent}%` : "No records"],
          ["Level completion", s.levelPercent === null ? "—" : `${s.levelPercent}%`],
        ],
        levels: data.levels,
        sessions: data.sessionRows,
      });
      toast.success("PDF report downloaded");
    } catch (e) {
      console.error(e);
      toast.error("Could not generate the PDF.");
    }
  };

  return (
    <div className="viz-root">
      <VizStyles />
      <AnalyticsFilterBar preset={f.preset} from={f.from} to={f.to} scope={f.scope} levelName={data.levels.find((l) => l.name === data.levelName)?.name ?? data.levelName} onExportPdf={exportPdf} />
      <p className="mb-4 text-xs text-muted-foreground">
        {scopeLabel} · {formatDateKey(f.from)} – {formatDateKey(f.to)} ({s.rangeDays} days)
      </p>

      <div className="kt-stagger grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Study hours" value={formatHours(s.totalMinutes)} hint="Self-study hour cells ticked" icon={Clock} />
        <StatCard label="Average per day" value={formatMinutes(s.avgDailyMinutes)} hint={`Across ${s.rangeDays} days`} icon={CalendarDays} />
        <StatCard label="Current streak" value={`${s.currentStreak}d`} hint={`Longest: ${s.longestStreak} days`} icon={Flame} accent="warning" />
        <StatCard label="Active days" value={`${s.activeDays}/${s.rangeDays}`} hint={`${percent(s.activeDays, s.rangeDays)}% of days`} icon={Trophy} accent="sky" />
        <StatCard label="Words added" value={s.vocabAdded} hint={`${s.vocabTotal} total · ${s.reviews} reviews`} icon={BookMarked} accent="success" />
        <StatCard label="Homework" value={`${percent(s.tasksCompleted, s.tasksTotal)}%`} hint={`${s.tasksCompleted}/${s.tasksTotal} tasks`} icon={ClipboardList} />
        <StatCard label="Attendance" value={s.attendanceRecords ? `${s.attendancePercent}%` : "—"} hint={s.attendanceRecords ? `${s.attendanceRecords} sessions in range` : "No records in range"} icon={CalendarCheck} accent="violet" />
        <StatCard label="Level completion" value={s.levelPercent === null ? "—" : `${s.levelPercent}%`} hint={data.levelName ?? "Select one level"} icon={GraduationCap} accent="sky" />
      </div>

      <div className="mt-4">
        <StudyTrendChart daily={data.daily} />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <VocabGrowthChart data={data.vocabGrowth} />
        <LevelComparisonChart levels={data.levels} />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <section className="rounded-2xl border bg-card p-5 shadow-soft sm:p-6">
          <h3 className="mb-4 text-[15px] font-semibold tracking-tight">Homework & units</h3>
          <div className="space-y-4">
            <MeterRow label="Homework tasks" done={s.tasksCompleted} total={s.tasksTotal} />
            <MeterRow label="Course units" done={s.unitsCompleted} total={s.unitsTotal} />
          </div>
        </section>
        <ChartCard
          title="Reading progress"
          description={`${s.booksCompleted} completed · ${s.booksReading} reading · ${s.booksCompletedInRange} finished in range`}
          table={{ head: ["Book", "Status", "Progress"], rows: data.books.map((b) => [b.title, b.status === "COMPLETED" ? "Completed" : "Reading", `${b.percent}%`]) }}
        >
          {data.books.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              <BookOpen className="mx-auto mb-2 size-5" /> No books in progress.
            </p>
          ) : (
            <div className="max-h-56 space-y-3 overflow-y-auto pr-1">
              {data.books.map((b, i) => (
                <MeterRow key={i} label={b.title} done={b.percent} total={100} percentOnly />
              ))}
            </div>
          )}
        </ChartCard>
        <YearlyTotals yearly={data.yearly} />
      </div>
    </div>
  );
}
