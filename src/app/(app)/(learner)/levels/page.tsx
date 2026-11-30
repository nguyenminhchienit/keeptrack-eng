import { db } from "@/lib/db";
import { getLearningContext } from "@/lib/dal/context";
import { computeLevelProgressMany, EMPTY_PROGRESS } from "@/features/tracking/progress";
import { parseJson } from "@/lib/utils";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/misc";
import { GroupedBarChart } from "@/components/admin/charts";
import { AvailableLevelsGrid, CurrentLevelCard, EnrolledLevelsGrid, NoLevelsState, type AvailableLevel, type EnrolledLevel } from "@/components/levels/levels-view";

export const metadata = { title: "My English Levels" };

type Requirements = { minOverallPercent?: number; sections?: Record<string, number> };

export default async function MyLevelsPage() {
  const { user, enrollments, enrollment } = await getLearningContext();

  const progress = await computeLevelProgressMany(enrollments.map((e) => ({ userId: user.id, enrollmentId: e.id })));
  const enrolled: EnrolledLevel[] = await Promise.all(
    enrollments.map(async (e) => {
      const p = progress.get(e.id) ?? EMPTY_PROGRESS;
      const req = parseJson<Requirements>(e.level.completionRequirements, {});
      const min = req.minOverallPercent ?? 100;
      const sectionReqs = Object.entries(req.sections ?? {});
      const unmet = sectionReqs.filter(([k, v]) => (p.sections.find((s) => s.key === k)?.percent ?? 100) < v);
      const canComplete = e.status === "ACTIVE" && p.overallPercent >= min && unmet.length === 0;
      const requirementText =
        e.status === "COMPLETED"
          ? "Level completed"
          : canComplete
            ? "Requirements met — you can complete this level"
            : `Complete at ${min}% overall${sectionReqs.length ? ` and ${sectionReqs.length} section target(s)` : ""}`;
      return {
        enrollmentId: e.id,
        code: e.level.code,
        name: e.level.name,
        description: e.level.description,
        status: e.status,
        enrolledAt: e.enrolledAt.toISOString(),
        completedAt: e.completedAt?.toISOString() ?? null,
        isCurrent: e.id === enrollment?.id,
        overallPercent: p.overallPercent,
        completedCells: p.completedCells,
        totalCells: p.totalCells,
        sections: p.sections.map((s) => ({ key: s.key, title: s.title, completed: s.completed, total: s.total, percent: s.percent })),
        canComplete,
        requirementText,
      };
    }),
  );

  const [levels, allEnrollments, levelGoals] = await Promise.all([
    db.englishLevel.findMany({ where: { deletedAt: null, status: "ACTIVE" }, orderBy: { displayOrder: "asc" }, include: { prerequisiteLevel: true } }),
    db.userLevelEnrollment.findMany({ where: { userId: user.id }, select: { levelId: true, status: true } }),
    enrollment ? db.levelGoal.findMany({ where: { levelId: enrollment.levelId }, orderBy: { displayOrder: "asc" } }) : Promise.resolve([]),
  ]);
  const statusByLevel = new Map(allEnrollments.map((e) => [e.levelId, e.status]));
  const available: AvailableLevel[] = levels
    .filter((l) => !statusByLevel.has(l.id) || statusByLevel.get(l.id) === "REVOKED")
    .map((l) => {
      const prereqDone = !l.prerequisiteLevelId || statusByLevel.get(l.prerequisiteLevelId) === "COMPLETED";
      const state: AvailableLevel["state"] =
        statusByLevel.get(l.id) === "REVOKED" ? "revoked" : !l.publishedVersionId ? "unpublished" : !l.openEnrollment ? "admin" : !prereqDone ? "locked-prereq" : "open";
      return {
        id: l.id,
        code: l.code,
        name: l.name,
        description: l.description,
        objectives: parseJson<string[]>(l.objectives, []),
        state,
        prerequisite: l.prerequisiteLevel?.name ?? null,
      };
    });

  const current = enrolled.find((l) => l.isCurrent);
  const completed = enrolled.filter((l) => l.status === "COMPLETED");
  // Comparison: one row per section title, one bar per level.
  const titles = [...new Set(enrolled.flatMap((l) => l.sections.map((s) => s.title)))];
  const comparison = [
    ...titles.map((t) => ({ name: t, ...Object.fromEntries(enrolled.map((l) => [l.code, l.sections.find((s) => s.title === t)?.percent ?? 0])) })),
    { name: "Overall", ...Object.fromEntries(enrolled.map((l) => [l.code, l.overallPercent])) },
  ];

  return (
    <div className="space-y-8">
      <PageHeader title="My English Levels" description="Each level has its own Keep-Track Sheet. Switching levels never changes your progress elsewhere." />
      {current ? <CurrentLevelCard level={current} /> : <NoLevelsState />}

      {levelGoals.length > 0 && current && (
        <Card>
          <CardHeader>
            <CardTitle>{current.code} learning goals</CardTitle>
            <CardDescription>Set by your teachers for this level</CardDescription>
          </CardHeader>
          <CardContent>
            <ol className="grid gap-2 sm:grid-cols-2">
              {levelGoals.map((g, i) => (
                <li key={g.id} className="flex items-start gap-2 rounded-lg border px-3 py-2 text-sm">
                  <span className="flex size-5 shrink-0 items-center justify-center rounded bg-primary/10 text-[11px] font-semibold text-primary">{i + 1}</span>
                  <span>
                    {g.title}
                    {g.description && <span className="block text-xs text-muted-foreground">{g.description}</span>}
                  </span>
                </li>
              ))}
            </ol>
          </CardContent>
        </Card>
      )}

      {enrolled.length > 0 && (
        <section>
          <h2 className="mb-3 text-sm font-semibold">Enrolled levels</h2>
          <EnrolledLevelsGrid levels={enrolled} />
        </section>
      )}

      {enrolled.length > 1 && (
        <Card>
          <CardHeader>
            <CardTitle>Progress comparison</CardTitle>
            <CardDescription>Completion of each Keep-Track Sheet section by level</CardDescription>
          </CardHeader>
          <CardContent>
            <GroupedBarChart data={comparison} keys={enrolled.map((l) => l.code)} height={280} />
          </CardContent>
        </Card>
      )}

      {completed.length > 0 && (
        <section>
          <h2 className="mb-3 text-sm font-semibold">Completed levels</h2>
          <div className="space-y-2">
            {completed.map((l) => (
              <div key={l.enrollmentId} className="flex items-center justify-between rounded-lg border bg-card px-4 py-3 text-sm">
                <span className="flex items-center gap-2 font-medium">
                  <span className="flex size-7 items-center justify-center rounded-md bg-success/12 text-[11px] font-bold text-success">{l.code}</span>
                  {l.name}
                </span>
                <span className="text-xs text-muted-foreground">
                  Completed {l.completedAt ? new Date(l.completedAt).toLocaleDateString() : ""} · {l.overallPercent}%
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      <section>
        <h2 className="mb-3 text-sm font-semibold">Available levels</h2>
        {available.length ? <AvailableLevelsGrid levels={available} /> : <p className="text-sm text-muted-foreground">You have access to every active level.</p>}
      </section>
    </div>
  );
}
