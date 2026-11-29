import "server-only";
import { db } from "@/lib/db";
import { parseJson } from "@/lib/utils";
import type { LevelStatus } from "@/lib/constants";
import type { LevelFormValues, TemplateOption } from "@/components/admin/level-form";

export async function getTemplateOptions(): Promise<TemplateOption[]> {
  const templates = await db.levelTemplate.findMany({
    orderBy: { createdAt: "asc" },
    include: {
      versions: {
        orderBy: { version: "desc" },
        include: { sections: { orderBy: { displayOrder: "asc" }, select: { key: true, title: true } } },
      },
    },
  });
  return templates.map((t) => ({
    id: t.id,
    name: t.name,
    status: t.status,
    versions: t.versions.map((v) => ({ id: v.id, version: v.version, status: v.status, sections: v.sections })),
  }));
}

type LevelRecord = Awaited<ReturnType<typeof db.englishLevel.findFirstOrThrow>>;

export function toLevelFormValues(l: LevelRecord): LevelFormValues & { id: string } {
  const req = parseJson<{ minOverallPercent?: number; sections?: Record<string, number> }>(l.completionRequirements, {});
  return {
    id: l.id,
    code: l.code,
    name: l.name,
    description: l.description ?? "",
    status: l.status as LevelStatus,
    displayOrder: l.displayOrder,
    isDefault: l.isDefault,
    openEnrollment: l.openEnrollment,
    prerequisiteLevelId: l.prerequisiteLevelId ?? "",
    objectives: parseJson<string[]>(l.objectives, []),
    minOverallPercent: req.minOverallPercent ?? 100,
    sectionRequirements: req.sections ?? {},
    templateId: l.templateId ?? "",
    publishedVersionId: l.publishedVersionId ?? "",
  };
}
