import Link from "next/link";
import { GraduationCap } from "lucide-react";
import { db } from "@/lib/db";
import { getLearningContext } from "@/lib/dal/context";
import { todayKey } from "@/lib/dates";
import { ensureSheetBacking } from "@/features/tracking/sheet";
import { EmptyState, PageHeader } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { AttendanceView } from "@/components/attendance/attendance-view";

export const metadata = { title: "Attendance" };

export default async function AttendancePage({ searchParams }: { searchParams: Promise<{ class?: string }> }) {
  const sp = await searchParams;
  const { user, enrollment, timezone } = await getLearningContext();
  if (!enrollment) {
    return (
      <EmptyState
        icon={GraduationCap}
        title="No English level selected"
        description="Your teacher adds you to a class and its level. Your class attendance will show up here."
        action={
          <Button asChild>
            <Link href="/levels">My levels</Link>
          </Button>
        }
      />
    );
  }
  await ensureSheetBacking(user.id, enrollment);
  const classes = await db.classGroup.findMany({
    where: { userId: user.id, enrollmentId: enrollment.id },
    orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }],
    include: { records: { orderBy: { sessionNumber: "asc" } } },
  });
  const sheetCells = enrollment.templateVersion.sections.find((s) => s.type === "ATTENDANCE")?.cellCount ?? null;

  if (!classes.length) {
    return (
      <>
        <PageHeader title="Attendance" />
        <EmptyState icon={GraduationCap} title="No classes yet" description="This level has no attendance section. Ask an administrator to add one to the template." />
      </>
    );
  }
  const activeId = classes.find((c) => c.id === sp.class)?.id ?? classes[0]!.id;

  return (
    <>
      <PageHeader title="Attendance" description={`Class attendance for ${enrollment.level.name}. Present and late both count as attended.`} />
      <AttendanceView
        classes={classes.map((c) => ({
          id: c.id,
          name: c.name,
          teacher: c.teacher,
          schedule: c.schedule,
          totalSessions: c.totalSessions,
          isPrimary: c.isPrimary,
          records: c.records.map((r) => ({ id: r.id, sessionNumber: r.sessionNumber, date: r.date, status: r.status, notes: r.notes })),
        }))}
        activeId={activeId}
        today={todayKey(timezone)}
        sheetCells={sheetCells}
      />
    </>
  );
}
