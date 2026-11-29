"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { ActionError, runAction } from "@/lib/action";
import { audit, requireAdminAction } from "@/lib/dal/context";
import { LEVEL_STATUSES } from "@/lib/constants";
import { copyVersion, latestVersion } from "./templates-service";

function revalidateLevels(id?: string) {
  revalidatePath("/admin/levels");
  if (id) revalidatePath(`/admin/levels/${id}`);
  revalidatePath("/admin");
  revalidatePath("/levels");
}

const levelSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1, "Code is required")
    .max(12)
    .regex(/^[A-Za-z0-9_-]+$/, "Use letters, numbers, - or _")
    .transform((v) => v.toUpperCase()),
  name: z.string().trim().min(1, "Name is required").max(80),
  description: z.string().trim().max(1000).optional().nullable(),
  status: z.enum(LEVEL_STATUSES),
  displayOrder: z.coerce.number().int().min(0).max(1000),
  isDefault: z.boolean(),
  openEnrollment: z.boolean(),
  prerequisiteLevelId: z.string().uuid().optional().nullable().or(z.literal("")),
  objectives: z.array(z.string().trim().min(1).max(300)).max(30),
  minOverallPercent: z.coerce.number().int().min(0).max(100),
  sectionRequirements: z.record(z.string(), z.coerce.number().int().min(0).max(100)).optional(),
  // Template assignment
  templateMode: z.enum(["none", "existing", "duplicate"]),
  templateId: z.string().uuid().optional().nullable().or(z.literal("")),
  publishedVersionId: z.string().uuid().optional().nullable().or(z.literal("")),
});

export type LevelInput = z.input<typeof levelSchema>;

async function resolveTemplate(data: z.infer<typeof levelSchema>, levelCode: string) {
  if (data.templateMode === "none" || !data.templateId) return { templateId: null, publishedVersionId: null };
  if (data.templateMode === "duplicate") {
    const source = await db.levelTemplate.findUnique({ where: { id: data.templateId } });
    if (!source) throw new ActionError("Template to duplicate not found.");
    const v = await latestVersion(source.id);
    if (!v) throw new ActionError("That template has no versions.");
    const t = await db.$transaction(async (tx) => {
      const t = await tx.levelTemplate.create({
        data: { name: `${levelCode} Keep-Track Sheet`, description: `Duplicated from "${source.name}".`, sourceTemplateId: source.id },
      });
      await copyVersion(tx, v.id, t.id, `Duplicated from "${source.name}" v${v.version}`);
      return t;
    });
    // The duplicate starts as a draft: the level gets its sheet once the draft is published.
    return { templateId: t.id, publishedVersionId: null };
  }
  const template = await db.levelTemplate.findUnique({ where: { id: data.templateId } });
  if (!template) throw new ActionError("Template not found.");
  let versionId = data.publishedVersionId || null;
  if (versionId) {
    const v = await db.templateVersion.findFirst({ where: { id: versionId, templateId: template.id, status: { not: "DRAFT" } } });
    if (!v) throw new ActionError("Choose a published version of the selected template.");
  } else {
    const v = await db.templateVersion.findFirst({ where: { templateId: template.id, status: "PUBLISHED" }, orderBy: { version: "desc" } });
    versionId = v?.id ?? null;
  }
  return { templateId: template.id, publishedVersionId: versionId };
}

function levelData(data: z.infer<typeof levelSchema>) {
  const sections = Object.fromEntries(Object.entries(data.sectionRequirements ?? {}).filter(([, v]) => v > 0));
  return {
    code: data.code,
    name: data.name,
    description: data.description || null,
    status: data.status,
    displayOrder: data.displayOrder,
    isDefault: data.isDefault,
    openEnrollment: data.openEnrollment,
    prerequisiteLevelId: data.prerequisiteLevelId || null,
    objectives: JSON.stringify(data.objectives),
    completionRequirements: JSON.stringify({ minOverallPercent: data.minOverallPercent, ...(Object.keys(sections).length ? { sections } : {}) }),
  };
}

export async function createLevelAction(input: LevelInput) {
  return runAction(async () => {
    const admin = await requireAdminAction();
    const data = levelSchema.parse(input);
    if (await db.englishLevel.findUnique({ where: { code: data.code } })) throw new ActionError(`Level code ${data.code} already exists.`);
    if (data.prerequisiteLevelId && !(await db.englishLevel.findUnique({ where: { id: data.prerequisiteLevelId } }))) {
      throw new ActionError("Prerequisite level not found.");
    }
    const tpl = await resolveTemplate(data, data.code);
    const level = await db.$transaction(async (tx) => {
      if (data.isDefault) await tx.englishLevel.updateMany({ where: { isDefault: true }, data: { isDefault: false } });
      return tx.englishLevel.create({ data: { ...levelData(data), ...tpl } });
    });
    await audit(admin.id, "level.create", "EnglishLevel", level.id, { code: level.code, templateMode: data.templateMode });
    revalidateLevels();
    revalidatePath("/admin/templates");
    return level.id;
  }, "Level created.");
}

export async function updateLevelAction(id: string, input: LevelInput) {
  return runAction(async () => {
    const admin = await requireAdminAction();
    const data = levelSchema.parse(input);
    const level = await db.englishLevel.findFirst({ where: { id, deletedAt: null } });
    if (!level) throw new ActionError("Level not found.");
    const clash = await db.englishLevel.findFirst({ where: { code: data.code, id: { not: id } } });
    if (clash) throw new ActionError(`Level code ${data.code} already exists.`);
    if (data.prerequisiteLevelId === id) throw new ActionError("A level cannot be its own prerequisite.");
    if (data.isDefault && data.status !== "ACTIVE") throw new ActionError("The default level must be active.");
    // Template changes only affect NEW enrollments; existing ones keep their pinned version.
    const tpl =
      data.templateMode === "existing" && data.templateId === level.templateId && !data.publishedVersionId
        ? { templateId: level.templateId, publishedVersionId: level.publishedVersionId }
        : await resolveTemplate(data, data.code);
    await db.$transaction(async (tx) => {
      if (data.isDefault) await tx.englishLevel.updateMany({ where: { isDefault: true, id: { not: id } }, data: { isDefault: false } });
      await tx.englishLevel.update({ where: { id }, data: { ...levelData(data), ...tpl } });
    });
    await audit(admin.id, "level.update", "EnglishLevel", id, { code: data.code, status: data.status });
    revalidateLevels(id);
  }, "Level saved.");
}

export async function setLevelStatusAction(id: string, status: (typeof LEVEL_STATUSES)[number]) {
  return runAction(async () => {
    const admin = await requireAdminAction();
    const s = z.enum(LEVEL_STATUSES).parse(status);
    const level = await db.englishLevel.findFirst({ where: { id, deletedAt: null } });
    if (!level) throw new ActionError("Level not found.");
    if (level.isDefault && s !== "ACTIVE") throw new ActionError("Choose another default level before deactivating this one.");
    await db.englishLevel.update({ where: { id }, data: { status: s } });
    await audit(admin.id, `level.${s.toLowerCase()}`, "EnglishLevel", id);
    revalidateLevels(id);
  }, `Level ${status.toLowerCase()}.`);
}

/** Duplicate a level with a new code; its template is deep-copied into an independent draft template. */
export async function duplicateLevelAction(id: string, input: { code: string; name: string }) {
  return runAction(async () => {
    const admin = await requireAdminAction();
    const src = await db.englishLevel.findFirst({ where: { id, deletedAt: null }, include: { levelGoals: true } });
    if (!src) throw new ActionError("Level not found.");
    const data = z
      .object({
        code: z.string().trim().min(1).max(12).regex(/^[A-Za-z0-9_-]+$/, "Use letters, numbers, - or _").transform((v) => v.toUpperCase()),
        name: z.string().trim().min(1).max(80),
      })
      .parse(input);
    if (await db.englishLevel.findUnique({ where: { code: data.code } })) throw new ActionError(`Level code ${data.code} already exists.`);
    const sourceVersion = src.publishedVersionId
      ? await db.templateVersion.findUnique({ where: { id: src.publishedVersionId } })
      : src.templateId
        ? await latestVersion(src.templateId)
        : null;
    const level = await db.$transaction(async (tx) => {
      let templateId: string | null = null;
      if (sourceVersion) {
        const t = await tx.levelTemplate.create({
          data: { name: `${data.code} Keep-Track Sheet`, description: `Duplicated from level ${src.code}.`, sourceTemplateId: sourceVersion.templateId },
        });
        await copyVersion(tx, sourceVersion.id, t.id, `Duplicated from level ${src.code} (template v${sourceVersion.version})`);
        templateId = t.id;
      }
      const max = await tx.englishLevel.aggregate({ _max: { displayOrder: true } });
      return tx.englishLevel.create({
        data: {
          code: data.code,
          name: data.name,
          description: src.description,
          status: "INACTIVE",
          isDefault: false,
          displayOrder: (max._max.displayOrder ?? 0) + 1,
          openEnrollment: src.openEnrollment,
          objectives: src.objectives,
          completionRequirements: src.completionRequirements,
          prerequisiteLevelId: src.id,
          templateId,
          publishedVersionId: null,
          levelGoals: { create: src.levelGoals.map((g) => ({ title: g.title, description: g.description, displayOrder: g.displayOrder })) },
        },
      });
    });
    await audit(admin.id, "level.duplicate", "EnglishLevel", level.id, { from: src.code, code: level.code });
    revalidateLevels();
    revalidatePath("/admin/templates");
    return level.id;
  }, "Level duplicated as inactive. Customize and publish its template, then activate it.");
}

/** Hard delete only when no user was ever enrolled. Otherwise archive to preserve history. */
export async function deleteLevelAction(id: string) {
  return runAction(async () => {
    const admin = await requireAdminAction();
    const level = await db.englishLevel.findUnique({ where: { id }, include: { _count: { select: { enrollments: true } } } });
    if (!level) throw new ActionError("Level not found.");
    if (level._count.enrollments > 0) {
      throw new ActionError(`${level.code} has ${level._count.enrollments} enrollment(s) with learning history. Archive it instead.`);
    }
    if (level.isDefault) throw new ActionError("The default level cannot be deleted.");
    await db.englishLevel.delete({ where: { id } });
    await audit(admin.id, "level.delete", "EnglishLevel", id, { code: level.code });
    revalidateLevels();
  }, "Level deleted.");
}

// ── Level learning goals ────────────────────────────────────

const goalSchema = z.object({ title: z.string().trim().min(1, "Title is required").max(200), description: z.string().trim().max(1000).optional().nullable() });

export async function addLevelGoalAction(levelId: string, input: z.input<typeof goalSchema>) {
  return runAction(async () => {
    const admin = await requireAdminAction();
    const data = goalSchema.parse(input);
    const max = await db.levelGoal.aggregate({ where: { levelId }, _max: { displayOrder: true } });
    const g = await db.levelGoal.create({ data: { levelId, title: data.title, description: data.description || null, displayOrder: (max._max.displayOrder ?? -1) + 1 } });
    await audit(admin.id, "levelGoal.create", "LevelGoal", g.id, { levelId });
    revalidateLevels(levelId);
  }, "Goal added.");
}

export async function updateLevelGoalAction(id: string, input: z.input<typeof goalSchema>) {
  return runAction(async () => {
    const admin = await requireAdminAction();
    const data = goalSchema.parse(input);
    const g = await db.levelGoal.update({ where: { id }, data: { title: data.title, description: data.description || null } });
    await audit(admin.id, "levelGoal.update", "LevelGoal", id);
    revalidateLevels(g.levelId);
  }, "Goal saved.");
}

export async function deleteLevelGoalAction(id: string) {
  return runAction(async () => {
    const admin = await requireAdminAction();
    const g = await db.levelGoal.delete({ where: { id } });
    await audit(admin.id, "levelGoal.delete", "LevelGoal", id);
    revalidateLevels(g.levelId);
  }, "Goal removed.");
}

export async function moveLevelGoalAction(id: string, direction: -1 | 1) {
  return runAction(async () => {
    await requireAdminAction();
    const g = await db.levelGoal.findUnique({ where: { id } });
    if (!g) throw new ActionError("Goal not found.");
    const goals = await db.levelGoal.findMany({ where: { levelId: g.levelId }, orderBy: { displayOrder: "asc" } });
    const idx = goals.findIndex((x) => x.id === id);
    const swap = goals[idx + direction];
    if (!swap) return;
    const order = goals.map((x) => x.id);
    [order[idx], order[idx + direction]] = [order[idx + direction]!, order[idx]!];
    await db.$transaction(order.map((gid, i) => db.levelGoal.update({ where: { id: gid }, data: { displayOrder: i } })));
    revalidateLevels(g.levelId);
  });
}
