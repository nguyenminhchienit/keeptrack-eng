import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/dal/context";
import { PageHeader } from "@/components/ui/misc";
import { LevelsManager, type LevelRow } from "@/components/admin/levels-manager";
import { getTemplateOptions, toLevelFormValues } from "@/features/admin/queries";

export const metadata = { title: "English Levels Management" };

export default async function AdminLevelsPage() {
  await requireAdmin();
  const [levels, templates, counts] = await Promise.all([
    db.englishLevel.findMany({
      where: { deletedAt: null },
      orderBy: [{ displayOrder: "asc" }, { code: "asc" }],
      include: { template: true, publishedVersion: true, prerequisiteLevel: true },
    }),
    getTemplateOptions(),
    db.userLevelEnrollment.groupBy({ by: ["levelId", "status"], _count: true }),
  ]);
  const rows: LevelRow[] = levels.map((l) => {
    const c = (s: string) => counts.find((x) => x.levelId === l.id && x.status === s)?._count ?? 0;
    return {
      values: toLevelFormValues(l),
      templateName: l.template?.name ?? null,
      versionLabel: l.publishedVersion ? `v${l.publishedVersion.version}` : null,
      enrolled: c("ACTIVE") + c("REVOKED"),
      completed: c("COMPLETED"),
      prerequisiteCode: l.prerequisiteLevel?.code ?? null,
    };
  });
  return (
    <div>
      <PageHeader title="English Levels" description="Create, configure and publish levels. New levels never require code changes." />
      <LevelsManager rows={rows} templates={templates} />
    </div>
  );
}
