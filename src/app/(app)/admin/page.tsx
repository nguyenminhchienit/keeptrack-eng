import Link from "next/link";
import { formatDistanceToNow } from "date-fns";
import { Activity, GraduationCap, Layers, Timer, UserCheck, Users } from "lucide-react";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/dal/context";
import { dateKeyRange, formatDateKey, shiftDateKey, todayKey } from "@/lib/dates";
import { formatHours, percent } from "@/lib/utils";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge, PageHeader, StatCard, Table, TBody, TD, TH, THead, TR } from "@/components/ui/misc";
import { Progress } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { ActivityAreaChart } from "@/components/admin/charts";

export const metadata = { title: "Admin Dashboard" };

export default async function AdminOverviewPage() {
  const admin = await requireAdmin();
  const tz = admin.settings?.timezone ?? "UTC";
  const today = todayKey(tz);
  const from = shiftDateKey(today, -29);
  const activeSince = new Date(Date.now() - 30 * 86_400_000);

  const [totalUsers, activeUsers, adminCount, levels, enrollmentGroups, activity, recentUsers, totalMinutes] = await Promise.all([
    db.user.count(),
    db.user.count({ where: { isActive: true, lastActiveAt: { gte: activeSince } } }),
    db.user.count({ where: { role: "ADMIN" } }),
    db.englishLevel.findMany({ where: { deletedAt: null }, orderBy: { displayOrder: "asc" } }),
    db.userLevelEnrollment.groupBy({ by: ["levelId", "status"], _count: true }),
    db.studySession.groupBy({ by: ["localDate"], where: { localDate: { gte: from, lte: today } }, _sum: { durationMinutes: true }, _count: true }),
    db.user.findMany({ orderBy: { createdAt: "desc" }, take: 6, include: { profile: true } }),
    db.studySession.aggregate({ where: { localDate: { gte: from } }, _sum: { durationMinutes: true }, _count: true }),
  ]);

  const byDate = new Map(activity.map((a) => [a.localDate, a]));
  const chart = dateKeyRange(from, today).map((d) => ({
    date: d,
    label: formatDateKey(d, "MMM d"),
    minutes: byDate.get(d)?._sum.durationMinutes ?? 0,
    sessions: byDate.get(d)?._count ?? 0,
  }));

  const levelStats = levels.map((l) => {
    const rows = enrollmentGroups.filter((g) => g.levelId === l.id);
    const count = (s: string) => rows.find((r) => r.status === s)?._count ?? 0;
    const active = count("ACTIVE");
    const completed = count("COMPLETED");
    const revoked = count("REVOKED");
    return { level: l, active, completed, revoked, total: active + completed };
  });
  const totalEnrollments = levelStats.reduce((a, s) => a + s.total, 0);
  const totalCompleted = levelStats.reduce((a, s) => a + s.completed, 0);

  return (
    <div>
      <PageHeader
        title="Admin Dashboard"
        description="Platform-wide overview of users, levels and learning activity."
        actions={
          <>
            <Button variant="outline" size="sm" asChild>
              <Link href="/admin/progress">Progress monitoring</Link>
            </Button>
            <Button size="sm" asChild>
              <Link href="/admin/levels">Manage levels</Link>
            </Button>
          </>
        }
      />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Total users" value={totalUsers} hint={`${adminCount} administrator${adminCount === 1 ? "" : "s"}`} icon={Users} />
        <StatCard label="Active users (30d)" value={activeUsers} hint={`${percent(activeUsers, totalUsers)}% of all users`} icon={Activity} accent="violet" />
        <StatCard label="English levels" value={levels.length} hint={`${levels.filter((l) => l.status === "ACTIVE").length} active`} icon={Layers} accent="sky" />
        <StatCard label="Study time (30d)" value={`${formatHours(totalMinutes._sum.durationMinutes ?? 0)}h`} hint={`${totalMinutes._count} sessions`} icon={Timer} accent="success" />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Learning activity</CardTitle>
            <CardDescription>Minutes studied per day across all users, last 30 days</CardDescription>
          </CardHeader>
          <CardContent>
            <ActivityAreaChart data={chart} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Enrollments</CardTitle>
            <CardDescription>
              {totalEnrollments} enrollments · {totalCompleted} completed ({percent(totalCompleted, totalEnrollments)}%)
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {levelStats.map((s) => (
              <div key={s.level.id} className="space-y-1.5">
                <div className="flex items-center justify-between text-sm">
                  <Link href={`/admin/levels/${s.level.id}`} className="flex items-center gap-2 font-medium hover:text-primary">
                    <span className="flex size-6 items-center justify-center rounded-md bg-primary/10 text-[10px] font-bold text-primary">{s.level.code}</span>
                    {s.level.name}
                  </Link>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {s.active} active · {s.completed} done
                  </span>
                </div>
                <Progress value={percent(s.completed, s.total)} className="h-1.5" indicatorClassName="bg-success" />
              </div>
            ))}
            {!levelStats.length && <p className="text-sm text-muted-foreground">No levels yet.</p>}
          </CardContent>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Level completion</CardTitle>
            <CardDescription>Completed enrollments per level</CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <THead>
                <TR>
                  <TH>Level</TH>
                  <TH>Status</TH>
                  <TH className="text-right">Enrolled</TH>
                  <TH className="text-right">Completed</TH>
                  <TH className="text-right">Rate</TH>
                </TR>
              </THead>
              <TBody>
                {levelStats.map((s) => (
                  <TR key={s.level.id}>
                    <TD className="font-medium">{s.level.code}</TD>
                    <TD>
                      <Badge variant={s.level.status === "ACTIVE" ? "success" : s.level.status === "ARCHIVED" ? "outline" : "secondary"}>{s.level.status.toLowerCase()}</Badge>
                    </TD>
                    <TD className="text-right tabular-nums">{s.total}</TD>
                    <TD className="text-right tabular-nums">{s.completed}</TD>
                    <TD className="text-right tabular-nums">{percent(s.completed, s.total)}%</TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Recent registrations</CardTitle>
              <CardDescription>Newest accounts</CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/admin/users">All users</Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-1">
            {recentUsers.map((u) => (
              <Link key={u.id} href={`/admin/users/${u.id}`} className="flex items-center justify-between rounded-lg px-2 py-2 text-sm hover:bg-accent">
                <span className="flex min-w-0 items-center gap-2">
                  <UserCheck className="size-4 shrink-0 text-muted-foreground" />
                  <span className="truncate font-medium">{u.profile?.fullName ?? u.email}</span>
                  {u.role === "ADMIN" && <Badge variant="violet">Admin</Badge>}
                  {u.isDemo && <Badge variant="outline">Demo</Badge>}
                </span>
                <span className="shrink-0 text-xs text-muted-foreground">{formatDistanceToNow(u.createdAt, { addSuffix: true })}</span>
              </Link>
            ))}
            {!recentUsers.length && (
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <GraduationCap className="size-4" /> No users yet.
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
