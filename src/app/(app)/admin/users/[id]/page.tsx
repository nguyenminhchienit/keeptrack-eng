import Link from "next/link";
import { notFound } from "next/navigation";
import { format, formatDistanceToNow } from "date-fns";
import { ArrowLeft, BookOpen, BookMarked, Lock, Timer, UserCheck } from "lucide-react";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/dal/context";
import { computeLevelProgress } from "@/features/tracking/progress";
import { formatHours } from "@/lib/utils";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge, EmptyState, PageHeader, StatCard } from "@/components/ui/misc";
import { Progress } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { UserAccountButtons } from "@/components/admin/user-actions";
import { ROLE_LABELS, type Role } from "@/lib/constants";
import { EnrollmentRowActions } from "@/components/admin/enrollments-manager";

export const metadata = { title: "User details" };

export default async function AdminUserDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin();
  const { id } = await params;
  const user = await db.user.findUnique({
    where: { id },
    include: {
      profile: true,
      settings: true,
      enrollments: { include: { level: true, templateVersion: { include: { template: true } } }, orderBy: { enrolledAt: "asc" } },
    },
  });
  if (!user) notFound();
  const [minutes, vocab, books] = await Promise.all([
    db.studySession.aggregate({ where: { userId: id }, _sum: { durationMinutes: true }, _count: true }),
    db.vocabularyItem.count({ where: { userId: id, deletedAt: null } }),
    db.book.count({ where: { userId: id, deletedAt: null, status: "COMPLETED" } }),
  ]);
  const progress = await Promise.all(
    user.enrollments.map(async (e) => {
      const m = await db.studySession.aggregate({ where: { userId: id, enrollmentId: e.id }, _sum: { durationMinutes: true } });
      return { e, p: await computeLevelProgress(id, e.id), minutes: m._sum.durationMinutes ?? 0 };
    }),
  );
  const name = user.profile?.fullName ?? user.email;

  return (
    <div>
      <Link href="/admin/users" className="mb-3 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-3.5" /> All users
      </Link>
      <PageHeader
        eyebrow={
          <div className="flex items-center gap-1.5">
            <Badge variant={user.role === "ADMIN" ? "violet" : user.role === "TEACHER" ? "sky" : "secondary"}>{ROLE_LABELS[user.role as Role] ?? user.role}</Badge>
            <Badge variant={user.isActive ? "success" : "destructive"}>{user.isActive ? "active" : "deactivated"}</Badge>
            {user.emailVerifiedAt ? <Badge variant="outline">email verified</Badge> : <Badge variant="warning">email not verified</Badge>}
            {user.isDemo && <Badge variant="outline">demo data</Badge>}
          </div>
        }
        title={name}
        description={`${user.email}${user.profile?.className ? ` · ${user.profile.className}` : ""}`}
        actions={<UserAccountButtons userId={user.id} email={user.email} isActive={user.isActive} role={user.role} isSelf={user.id === admin.id} />}
      />

      <div className="mb-4 flex items-start gap-3 rounded-xl border bg-muted/40 p-3 text-xs text-muted-foreground">
        <Lock className="mt-0.5 size-3.5 shrink-0" />
        Learning records are private to the learner. Administrators can view progress and manage level access but cannot edit study records.
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Study time" value={`${formatHours(minutes._sum.durationMinutes ?? 0)}h`} hint={`${minutes._count} sessions`} icon={Timer} />
        <StatCard label="Vocabulary" value={vocab} hint="words saved" icon={BookMarked} accent="violet" />
        <StatCard label="Books completed" value={books} icon={BookOpen} accent="sky" />
        <StatCard
          label="Last active"
          value={<span className="text-base">{user.lastActiveAt ? formatDistanceToNow(user.lastActiveAt, { addSuffix: true }) : "Never"}</span>}
          hint={`Joined ${format(user.createdAt, "MMM d, yyyy")}`}
          icon={UserCheck}
          accent="success"
        />
      </div>

      <div className="mt-6 mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold">Levels</h2>
        <Button size="sm" variant="outline" asChild>
          <Link href={`/admin/enrollments?user=${user.id}`}>Assign level</Link>
        </Button>
      </div>
      {progress.length === 0 ? (
        <EmptyState icon={UserCheck} title="Not enrolled in any level" />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {progress.map(({ e, p, minutes: m }) => (
            <Card key={e.id} className={e.status === "REVOKED" ? "opacity-70" : undefined}>
              <CardHeader className="flex-row items-start justify-between gap-2">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <span className="flex size-7 items-center justify-center rounded-md bg-primary/10 text-[11px] font-bold text-primary">{e.level.code}</span>
                    {e.level.name}
                    <Badge variant={e.status === "COMPLETED" ? "success" : e.status === "REVOKED" ? "destructive" : "default"}>{e.status.toLowerCase()}</Badge>
                  </CardTitle>
                  <CardDescription className="mt-1">
                    Enrolled {format(e.enrolledAt, "MMM d, yyyy")}
                    {e.completedAt ? ` · completed ${format(e.completedAt, "MMM d, yyyy")}` : ""} · {e.templateVersion.template.name} v{e.templateVersion.version} ·{" "}
                    {formatHours(m)}h studied
                    {user.profile?.currentEnrollmentId === e.id ? " · current level" : ""}
                  </CardDescription>
                </div>
                <EnrollmentRowActions enrollmentId={e.id} status={e.status} />
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex items-center gap-3">
                  <Progress value={p.overallPercent} />
                  <span className="w-28 shrink-0 text-right text-xs font-medium tabular-nums">
                    {p.completedCells}/{p.totalCells} · {p.overallPercent}%
                  </span>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {p.sections.map((s) => (
                    <div key={s.id} className="rounded-lg border px-3 py-2">
                      <div className="flex justify-between text-xs">
                        <span className="truncate font-medium">{s.title}</span>
                        <span className="tabular-nums text-muted-foreground">
                          {s.completed}/{s.total}
                        </span>
                      </div>
                      <Progress value={s.percent} className="mt-1.5 h-1" />
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
