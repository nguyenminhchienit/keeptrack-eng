import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth/session";
import { getAnalytics, parseFilter } from "@/features/analytics/queries";

function csvCell(v: unknown): string {
  let s = v === null || v === undefined ? "" : String(v);
  // Neutralise spreadsheet formula injection.
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

function toCsv(rows: unknown[][]): string {
  return "﻿" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n");
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ report: string }> }) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { report } = await params;
  if (!["sessions", "reviews", "summary"].includes(report)) return NextResponse.json({ error: "Unknown report" }, { status: 404 });

  const settings = user.settings ?? (await db.userSettings.findUnique({ where: { userId: user.id } }));
  const timezone = settings?.timezone ?? "UTC";
  const sp = req.nextUrl.searchParams;
  const filter = parseFilter({ range: sp.get("range") ?? undefined, from: sp.get("from") ?? undefined, to: sp.get("to") ?? undefined, scope: sp.get("scope") ?? undefined }, timezone);

  // Only honour the current enrollment if it still belongs to this user.
  const currentId = user.profile?.currentEnrollmentId ?? null;
  const owned = currentId ? await db.userLevelEnrollment.findFirst({ where: { id: currentId, userId: user.id, status: { not: "REVOKED" } } }) : null;
  const data = await getAnalytics(user.id, timezone, filter, owned?.id ?? null);

  let rows: unknown[][];
  if (report === "sessions") {
    rows = [["Date", "Self-study hour", "Minutes", "Level"], ...data.sessionRows.map((r) => [r.date, r.title, r.minutes, r.level])];
  } else if (report === "reviews") {
    rows = [["Date", "Word", "Rating", "Next interval (days)"], ...data.reviewRows.map((r) => [r.date, r.word, r.rating, r.intervalAfter])];
  } else {
    const s = data.summary;
    rows = [
      ["Metric", "Value"],
      ["Range", `${filter.from} to ${filter.to}`],
      ["Scope", filter.scope === "level" ? data.levelName ?? "Current level" : "All levels"],
      ["Total study minutes", s.totalMinutes],
      ["Total study hours", (s.totalMinutes / 60).toFixed(1)],
      ["Average per day (min)", s.avgDailyMinutes],
      ["Active days", `${s.activeDays}/${s.rangeDays}`],
      ["Current streak (days)", s.currentStreak],
      ["Longest streak (days)", s.longestStreak],
      ["Words added", s.vocabAdded],
      ["Vocabulary total", s.vocabTotal],
      ["Vocabulary reviews", s.reviews],
      ["Homework tasks completed", `${s.tasksCompleted}/${s.tasksTotal}`],
      ["Units completed", `${s.unitsCompleted}/${s.unitsTotal}`],
      ["Books completed", s.booksCompleted],
      ["Attendance %", s.attendancePercent],
      ["Level completion %", s.levelPercent ?? ""],
      [],
      ["Level", "Overall %", "Study minutes"],
      ...data.levels.map((l) => [l.name, l.overallPercent, l.totalMinutes]),
    ];
  }
  const filename = `keeptrack-${report}-${filter.from}_${filter.to}.csv`;
  return new NextResponse(toCsv(rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
