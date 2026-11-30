import Link from "next/link";
import { formatDistanceToNow } from "date-fns";
import { Activity, ArrowDown, ArrowUp } from "lucide-react";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/dal/context";
import { computeLevelProgressMany, EMPTY_PROGRESS } from "@/features/tracking/progress";
import { shiftDateKey, todayKey } from "@/lib/dates";
import { formatMinutes } from "@/lib/utils";
import { Badge, EmptyState, PageHeader, StatCard, Table, TBody, TD, TH, THead, TR } from "@/components/ui/misc";
import { Progress } from "@/components/ui/primitives";
import { UrlFilters } from "@/components/admin/user-actions";
import { GraduationCap, Timer, Users } from "lucide-react";

export const metadata = { title: "Progress Monitoring" };

const PERIODS: Record<string, number | null> = { "7": 7, "30": 30, "90": 90, all: null };
const SORTS = ["progress", "minutes", "active", "name"] as const;
type Sort = (typeof SORTS)[number];

export default async function AdminProgressPage({ searchParams }: { searchParams: Promise<{ level?: string; period?: string; sort?: string; dir?: string; q?: string; class?: string }> }) {
  const admin = await requireAdmin();
  const sp = await searchParams;
  const period = sp.period && sp.period in PERIODS ? sp.period : "30";
  const sort: Sort = (SORTS as readonly string[]).includes(sp.sort ?? "") ? (sp.sort as Sort) : "progress";
  const dir = sp.dir === "asc" ? "asc" : "desc";
  const days = PERIODS[period];
  const tz = admin.settings?.timezone ?? "UTC";
  const from = days ? shiftDateKey(todayKey(tz), -(days - 1)) : undefined;
  const q = sp.q?.trim();

  const where: Prisma.UserLevelEnrollmentWhereInput = {
    status: { not: "REVOKED" },
    ...(sp.level ? { levelId: sp.level } : {}),
    user: {
      ...(q ? { OR: [{ email: { contains: q } }, { profile: { fullName: { contains: q } } }] } : {}),
      ...(sp.class ? { profile: { className: sp.class } } : {}),
    },
  };
  const [levels, enrollments, classes] = await Promise.all([
    db.englishLevel.findMany({ where: { deletedAt: null }, orderBy: { displayOrder: "asc" } }),
    db.userLevelEnrollment.findMany({ where, take: 300, include: { user: { include: { profile: true } }, level: true } }),
    db.profile.findMany({ where: { className: { not: null } }, distinct: ["className"], select: { className: true } }),
  ]);
  const minutes = await db.studySession.groupBy({
    by: ["enrollmentId"],
    where: { enrollmentId: { in: enrollments.map((e) => e.id) }, ...(from ? { localDate: { gte: from } } : {}) },
    _sum: { durationMinutes: true },
    _count: true,
  });
  const minByEnrollment = new Map(minutes.map((m) => [m.enrollmentId, m]));
  const progress = await computeLevelProgressMany(enrollments.map((e) => ({ userId: e.userId, enrollmentId: e.id })));
  const rows = enrollments.map((e) => ({
    e,
    p: progress.get(e.id) ?? EMPTY_PROGRESS,
    minutes: minByEnrollment.get(e.id)?._sum.durationMinutes ?? 0,
    sessions: minByEnrollment.get(e.id)?._count ?? 0,
  }));
  const sign = dir === "asc" ? 1 : -1;
  rows.sort((a, b) => {
    switch (sort) {
      case "minutes":
        return sign * (a.minutes - b.minutes);
      case "active":
        return sign * ((a.e.user.lastActiveAt?.getTime() ?? 0) - (b.e.user.lastActiveAt?.getTime() ?? 0));
      case "name":
        return sign * (a.e.user.profile?.fullName ?? a.e.user.email).localeCompare(b.e.user.profile?.fullName ?? b.e.user.email);
      default:
        return sign * (a.p.overallPercent - b.p.overallPercent);
    }
  });
  // Column headers for per-section %: union of section titles in the result set.
  const sectionTitles = [...new Set(rows.flatMap((r) => r.p.sections.map((s) => s.title)))].slice(0, 6);
  const avg = rows.length ? Math.round(rows.reduce((a, r) => a + r.p.overallPercent, 0) / rows.length) : 0;
  const totalMinutes = rows.reduce((a, r) => a + r.minutes, 0);
  const activeLearners = rows.filter((r) => r.minutes > 0).length;

  const baseParams = new URLSearchParams(Object.entries(sp).filter(([, v]) => typeof v === "string" && v) as [string, string][]);
  const sortHref = (s: Sort) => {
    const p = new URLSearchParams(baseParams);
    p.set("sort", s);
    p.set("dir", sort === s && dir === "desc" ? "asc" : "desc");
    return `?${p.toString()}`;
  };
  const SortHead = ({ s, children, className }: { s: Sort; children: React.ReactNode; className?: string }) => (
    <TH className={className}>
      <Link href={sortHref(s)} className="inline-flex items-center gap-1 hover:text-foreground">
        {children}
        {sort === s && (dir === "desc" ? <ArrowDown className="size-3" /> : <ArrowUp className="size-3" />)}
      </Link>
    </TH>
  );

  return (
    <div>
      <PageHeader title="Progress Monitoring" description="Learner progress by user, level, class and time period — computed from real tracking records." />
      <UrlFilters
        searchPlaceholder="Search learner…"
        fields={[
          { name: "level", label: "Level", options: [{ value: "", label: "All levels" }, ...levels.map((l) => ({ value: l.id, label: l.code }))] },
          { name: "class", label: "Class", options: [{ value: "", label: "All classes" }, ...classes.map((c) => ({ value: c.className!, label: c.className! }))] },
          {
            name: "period",
            label: "Period",
            options: [
              { value: "30", label: "Last 30 days" },
              { value: "7", label: "Last 7 days" },
              { value: "90", label: "Last 90 days" },
              { value: "all", label: "All time" },
            ],
          },
        ]}
      />
      <div className="mb-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Enrollments shown" value={rows.length} icon={Users} />
        <StatCard label="Average sheet progress" value={`${avg}%`} icon={GraduationCap} accent="violet" />
        <StatCard label="Study time in period" value={formatMinutes(totalMinutes)} icon={Timer} accent="sky" />
        <StatCard label="Active learners in period" value={activeLearners} icon={Activity} accent="success" />
      </div>
      {rows.length === 0 ? (
        <EmptyState icon={Activity} title="No enrollments match these filters" />
      ) : (
        <div className="rounded-xl border bg-card">
          <Table>
            <THead>
              <TR>
                <SortHead s="name">Learner</SortHead>
                <TH className="hidden sm:table-cell">Level</TH>
                <SortHead s="progress" className="min-w-24 sm:min-w-36">
                  Overall
                </SortHead>
                {sectionTitles.map((t) => (
                  <TH key={t} className="hidden text-right xl:table-cell">
                    {t}
                  </TH>
                ))}
                <SortHead s="minutes" className="text-right">
                  Study time
                </SortHead>
                <SortHead s="active" className="hidden md:table-cell">
                  Last active
                </SortHead>
              </TR>
            </THead>
            <TBody>
              {rows.map(({ e, p, minutes: m, sessions }) => (
                <TR key={e.id}>
                  <TD>
                    <Link href={`/admin/users/${e.userId}`} className="font-medium hover:text-primary">
                      {e.user.profile?.fullName ?? e.user.email}
                    </Link>
                    <span className="block text-xs text-muted-foreground">{e.user.profile?.className ?? e.user.email}</span>
                  </TD>
                  <TD className="hidden sm:table-cell">
                    <Badge variant={e.status === "COMPLETED" ? "success" : "default"}>{e.level.code}</Badge>
                  </TD>
                  <TD>
                    <div className="flex items-center gap-2">
                      <Progress value={p.overallPercent} className="h-1.5" />
                      <span className="w-9 text-right text-xs tabular-nums">{p.overallPercent}%</span>
                    </div>
                  </TD>
                  {sectionTitles.map((t) => {
                    const s = p.sections.find((x) => x.title === t);
                    return (
                      <TD key={t} className="hidden text-right text-xs tabular-nums xl:table-cell">
                        {s ? `${s.percent}%` : "—"}
                      </TD>
                    );
                  })}
                  <TD className="text-right text-xs tabular-nums">
                    {formatMinutes(m)}
                    <span className="hidden text-muted-foreground sm:block">{sessions} sessions</span>
                  </TD>
                  <TD className="hidden text-xs text-muted-foreground md:table-cell">{e.user.lastActiveAt ? formatDistanceToNow(e.user.lastActiveAt, { addSuffix: true }) : "Never"}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </div>
      )}
    </div>
  );
}
