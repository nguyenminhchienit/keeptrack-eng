import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, LayoutTemplate, Users } from "lucide-react";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/dal/context";
import { computeLevelProgressMany, EMPTY_PROGRESS } from "@/features/tracking/progress";
import { getTemplateOptions, toLevelFormValues } from "@/features/admin/queries";
import { parseJson, percent } from "@/lib/utils";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge, EmptyState, PageHeader, StatCard, Table, TBody, TD, TH, THead, TR } from "@/components/ui/misc";
import { Progress } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { EditLevelButton, LevelStatusButtons } from "@/components/admin/levels-manager";
import { statusVariant } from "@/components/admin/status";
import { LevelGoalsEditor } from "@/components/admin/level-goals";
import { GroupedBarChart } from "@/components/admin/charts";
import { CheckCircle2, GraduationCap, Library } from "lucide-react";

export const metadata = { title: "Level details" };

const fmt = (d: Date) => d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

export default async function AdminLevelDetailPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const level = await db.englishLevel.findFirst({
    where: { id, deletedAt: null },
    include: {
      template: true,
      publishedVersion: { include: { sections: { orderBy: { displayOrder: "asc" } }, _count: { select: { rules: true } } } },
      prerequisiteLevel: true,
      levelGoals: { orderBy: { displayOrder: "asc" } },
      _count: { select: { materials: { where: { deletedAt: null } } } },
      enrollments: { include: { user: { include: { profile: true } }, templateVersion: true }, orderBy: { enrolledAt: "desc" } },
    },
  });
  if (!level) notFound();
  const [templates, allLevels] = await Promise.all([
    getTemplateOptions(),
    db.englishLevel.findMany({ where: { deletedAt: null }, orderBy: { displayOrder: "asc" }, select: { id: true, code: true, name: true } }),
  ]);

  const progressMap = await computeLevelProgressMany(level.enrollments.map((e) => ({ userId: e.userId, enrollmentId: e.id })));
  const progress = level.enrollments.map((e) => ({ e, p: progressMap.get(e.id) ?? EMPTY_PROGRESS }));
  const counted = progress.filter((x) => x.e.status !== "REVOKED");
  const avg = counted.length ? Math.round(counted.reduce((a, x) => a + x.p.overallPercent, 0) / counted.length) : 0;
  const completed = level.enrollments.filter((e) => e.status === "COMPLETED").length;

  // Average progress per section title (sections of differing template versions are merged by title).
  const bySection = new Map<string, number[]>();
  for (const x of counted) for (const s of x.p.sections) bySection.set(s.title, [...(bySection.get(s.title) ?? []), s.percent]);
  const sectionChart = [...bySection.entries()].map(([name, vals]) => ({ name, Average: Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) }));
  const objectives = parseJson<string[]>(level.objectives, []);
  const req = parseJson<{ minOverallPercent?: number; sections?: Record<string, number> }>(level.completionRequirements, {});
  const totalCells = level.publishedVersion?.sections.reduce((a, s) => a + s.cellCount, 0) ?? 0;

  return (
    <div>
      <Link href="/admin/levels" className="mb-3 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-3.5" /> All levels
      </Link>
      <PageHeader
        eyebrow={
          <div className="flex items-center gap-2">
            <Badge variant={statusVariant(level.status)}>{level.status.toLowerCase()}</Badge>
            {level.isDefault && <Badge variant="warning">Default</Badge>}
            <Badge variant={level.openEnrollment ? "default" : "outline"}>{level.openEnrollment ? "Open enrollment" : "Admin assigned"}</Badge>
          </div>
        }
        title={`${level.code} · ${level.name}`}
        description={level.description ?? undefined}
        actions={
          <>
            <LevelStatusButtons id={level.id} status={level.status} />
            <EditLevelButton values={toLevelFormValues(level)} levels={allLevels} templates={templates} />
          </>
        }
      />

      {!level.publishedVersionId && (
        <div className="mb-4 rounded-xl border border-warning/50 bg-warning/10 p-4 text-sm">
          <p className="font-medium">This level has no published tracking sheet yet.</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {level.templateId ? "Open its template, customize the draft and publish it (choose “apply to levels”)." : "Assign a template in Edit level."} Users cannot enroll until then.
          </p>
          {level.templateId && (
            <Button size="sm" className="mt-3" asChild>
              <Link href={`/admin/templates/${level.templateId}`}>
                <LayoutTemplate /> Open template
              </Link>
            </Button>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Enrolled users" value={counted.length} hint={`${level.enrollments.length - counted.length} access removed`} icon={Users} />
        <StatCard label="Completed" value={completed} hint={`${percent(completed, counted.length)}% completion rate`} icon={CheckCircle2} accent="success" />
        <StatCard label="Average progress" value={`${avg}%`} hint="Across enrolled users" icon={GraduationCap} accent="violet" />
        <StatCard label="Materials" value={level._count.materials} hint={<Link href="/admin/materials" className="hover:underline">Manage materials</Link>} icon={Library} accent="sky" />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Configuration</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex justify-between gap-2">
              <span className="text-muted-foreground">Template</span>
              {level.template ? (
                <Link href={`/admin/templates/${level.template.id}`} className="text-right font-medium text-primary hover:underline">
                  {level.template.name}
                </Link>
              ) : (
                <span>None</span>
              )}
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-muted-foreground">Version for new enrollments</span>
              <span className="font-medium">{level.publishedVersion ? `v${level.publishedVersion.version}` : "—"}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-muted-foreground">Sheet</span>
              <span className="font-medium">
                {level.publishedVersion ? `${level.publishedVersion.sections.length} sections · ${totalCells} cells · ${level.publishedVersion._count.rules} rules` : "—"}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-muted-foreground">Prerequisite</span>
              <span className="font-medium">{level.prerequisiteLevel ? level.prerequisiteLevel.code : "None"}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-muted-foreground">Display order</span>
              <span className="font-medium">{level.displayOrder}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-muted-foreground">Completion</span>
              <span className="text-right font-medium">
                ≥ {req.minOverallPercent ?? 100}% overall
                {Object.entries(req.sections ?? {}).map(([k, v]) => (
                  <span key={k} className="block text-xs font-normal text-muted-foreground">
                    {level.publishedVersion?.sections.find((s) => s.key === k)?.title ?? k}: ≥ {v}%
                  </span>
                ))}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-muted-foreground">Created</span>
              <span className="font-medium">{fmt(level.createdAt)}</span>
            </div>
            {objectives.length > 0 && (
              <div className="border-t pt-3">
                <p className="mb-1.5 text-xs font-medium text-muted-foreground">Learning objectives</p>
                <ul className="list-inside list-disc space-y-1">
                  {objectives.map((o) => (
                    <li key={o}>{o}</li>
                  ))}
                </ul>
              </div>
            )}
          </CardContent>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Average progress by section</CardTitle>
            <CardDescription>Computed from learners&apos; real tracking records</CardDescription>
          </CardHeader>
          <CardContent>
            {sectionChart.length ? <GroupedBarChart data={sectionChart} keys={["Average"]} /> : <p className="py-12 text-center text-sm text-muted-foreground">No enrolled users yet.</p>}
          </CardContent>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Enrolled users</CardTitle>
              <CardDescription>Read-only view of learner progress</CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild>
              <Link href={`/admin/enrollments?level=${level.id}`}>Manage enrollments</Link>
            </Button>
          </CardHeader>
          <CardContent>
            {progress.length === 0 ? (
              <EmptyState icon={Users} title="No enrollments yet" description="Assign this level to users from User Enrollments." />
            ) : (
              <Table>
                <THead>
                  <TR>
                    <TH>User</TH>
                    <TH>Status</TH>
                    <TH className="hidden sm:table-cell">Sheet</TH>
                    <TH className="min-w-32">Progress</TH>
                  </TR>
                </THead>
                <TBody>
                  {progress.map(({ e, p }) => (
                    <TR key={e.id}>
                      <TD>
                        <Link href={`/admin/users/${e.userId}`} className="font-medium hover:text-primary">
                          {e.user.profile?.fullName ?? e.user.email}
                        </Link>
                        <span className="block text-xs text-muted-foreground">Since {fmt(e.enrolledAt)}</span>
                      </TD>
                      <TD>
                        <Badge variant={e.status === "COMPLETED" ? "success" : e.status === "REVOKED" ? "destructive" : "default"}>{e.status.toLowerCase()}</Badge>
                      </TD>
                      <TD className="hidden text-xs text-muted-foreground sm:table-cell">v{e.templateVersion.version}</TD>
                      <TD>
                        <div className="flex items-center gap-2">
                          <Progress value={p.overallPercent} className="h-1.5" />
                          <span className="w-9 text-right text-xs tabular-nums">{p.overallPercent}%</span>
                        </div>
                      </TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Learning goals</CardTitle>
            <CardDescription>Shown to learners of this level</CardDescription>
          </CardHeader>
          <CardContent>
            <LevelGoalsEditor levelId={level.id} goals={level.levelGoals} />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
