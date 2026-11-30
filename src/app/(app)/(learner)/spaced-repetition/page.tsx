import Link from "next/link";
import { CalendarClock, CheckCircle2, GraduationCap, RotateCcw, Sparkles } from "lucide-react";
import { db } from "@/lib/db";
import { getLearningContext } from "@/lib/dal/context";
import { loadSheet } from "@/features/tracking/sheet";
import { getReviewData } from "@/features/vocabulary/queries";
import { PageHeader, StatCard, EmptyState } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { SpacedRepetitionSheetTable } from "@/components/spaced-repetition/sr-sheet-table";
import { SpacedRepetitionTabs } from "@/components/spaced-repetition/sr-tabs";

export const metadata = { title: "Spaced Repetition" };

export default async function SpacedRepetitionPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  const { user, enrollment, timezone } = await getLearningContext();
  const [sheet, data, collections] = await Promise.all([
    enrollment ? loadSheet(user.id, enrollment, timezone) : Promise.resolve(null),
    getReviewData(user.id, timezone, enrollment?.levelId ?? null),
    db.vocabularyCollection.findMany({ where: { userId: user.id }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  const srSection = sheet?.sections.find((s) => s.type === "SPACED_REPETITION") ?? null;
  const dueCount = data.overdue.length + data.dueToday.length;

  return (
    <>
      <PageHeader
        title="Spaced Repetition"
        description={`Your original ${srSection ? `${srSection.columns} × ${srSection.rows}` : ""} review table plus SM-2 vocabulary scheduling${enrollment ? ` for ${enrollment.level.name}` : ""}.`}
        actions={
          <Button asChild variant="outline">
            <Link href="/vocabulary">Manage vocabulary</Link>
          </Button>
        }
      />

      {srSection && sheet ? (
        <SpacedRepetitionSheetTable section={srSection} today={sheet.today} collections={collections} />
      ) : (
        <EmptyState
          icon={Sparkles}
          title={enrollment ? "This level's sheet has no spaced-repetition section" : "No English level selected"}
          description={enrollment ? "Vocabulary reviews below still work." : "Your teacher adds you to a class and its level to get your Keep-Track Sheet."}
          action={
            !enrollment ? (
              <Button size="sm" asChild>
                <Link href="/levels">My levels</Link>
              </Button>
            ) : undefined
          }
        />
      )}

      <div className="mt-8 space-y-4">
        <div>
          <h2 className="text-base font-semibold tracking-tight">Vocabulary reviews (SM-2)</h2>
          <p className="text-sm text-muted-foreground">Rate each word Again, Hard, Good or Easy — the next review is scheduled automatically.</p>
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard label="Due now" value={dueCount} hint={data.overdue.length ? `${data.overdue.length} overdue` : "incl. overdue"} icon={RotateCcw} accent={dueCount ? "warning" : "primary"} />
          <StatCard label="Completed today" value={data.completedToday} hint={`${data.reviewsToday} review(s)`} icon={CheckCircle2} accent="success" />
          <StatCard label="Upcoming (7 days)" value={data.upcoming.length} hint={`${data.fresh.length} new word(s) waiting`} icon={CalendarClock} accent="sky" />
          <StatCard label="Mastered" value={data.mastered.length} hint={`of ${data.total} word(s)`} icon={GraduationCap} accent="violet" />
        </div>
        <SpacedRepetitionTabs data={data} initialTab={tab ?? "review"} />
      </div>
    </>
  );
}
