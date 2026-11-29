"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { ActionError, runAction } from "@/lib/action";
import { audit, requireAdminAction } from "@/lib/dal/context";
import { ORIGINAL_RULES, SECTION_TYPES } from "@/lib/constants";
import { ORIGINAL_SHEET_SECTIONS } from "@/lib/templates/cells";
import { copyVersion, latestVersion, writeDraft } from "./templates-service";

function revalidateTemplates(id?: string) {
  revalidatePath("/admin/templates");
  if (id) revalidatePath(`/admin/templates/${id}`);
  revalidatePath("/admin/levels");
}

const templateMeta = z.object({
  name: z.string().trim().min(2, "Name is required").max(120),
  description: z.string().trim().max(1000).optional().nullable(),
});

/** Create a new template with a v1 DRAFT. Starts from the original sheet structure or empty. */
export async function createTemplateAction(input: z.input<typeof templateMeta> & { start: "original" | "blank" }) {
  return runAction(async () => {
    const admin = await requireAdminAction();
    const data = templateMeta.parse(input);
    const template = await db.$transaction(async (tx) => {
      const t = await tx.levelTemplate.create({ data: { name: data.name, description: data.description || null } });
      const v = await tx.templateVersion.create({ data: { templateId: t.id, version: 1, status: "DRAFT", notes: "Initial draft" } });
      const sections =
        input.start === "original"
          ? ORIGINAL_SHEET_SECTIONS.map((s) => ({ ...s, intervals: (s.config?.intervals as number[] | undefined) ?? null, completionPercent: 100 }))
          : [{ key: "hours", type: "HOURS" as const, title: "Self-study hours", cellCount: 50, rows: 1, columns: 10, numberingStart: 1, labelFormat: "{n}", completionPercent: 100 }];
      await writeDraft(tx, v.id, sections, input.start === "original" ? [...ORIGINAL_RULES] : []);
      return t;
    });
    await audit(admin.id, "template.create", "LevelTemplate", template.id, { name: data.name, start: input.start });
    revalidateTemplates();
    return template.id;
  }, "Template created.");
}

export async function updateTemplateMetaAction(id: string, input: z.input<typeof templateMeta>) {
  return runAction(async () => {
    const admin = await requireAdminAction();
    const data = templateMeta.parse(input);
    await db.levelTemplate.update({ where: { id }, data: { name: data.name, description: data.description || null } });
    await audit(admin.id, "template.update", "LevelTemplate", id, data);
    revalidateTemplates(id);
  }, "Template updated.");
}

/** Duplicate a template: deep copy of its latest version into a brand-new, independent template (v1 DRAFT). */
export async function duplicateTemplateAction(id: string, name?: string) {
  return runAction(async () => {
    const admin = await requireAdminAction();
    const source = await db.levelTemplate.findUnique({ where: { id } });
    if (!source) throw new ActionError("Template not found.");
    const v = await latestVersion(id);
    if (!v) throw new ActionError("This template has no versions to copy.");
    const copy = await db.$transaction(async (tx) => {
      const t = await tx.levelTemplate.create({
        data: { name: name?.trim() || `${source.name} (copy)`, description: source.description, sourceTemplateId: source.id },
      });
      await copyVersion(tx, v.id, t.id, `Duplicated from "${source.name}" v${v.version}`);
      return t;
    });
    await audit(admin.id, "template.duplicate", "LevelTemplate", copy.id, { from: id, version: v.version });
    revalidateTemplates();
    return copy.id;
  }, "Template duplicated.");
}

export async function setTemplateArchivedAction(id: string, archived: boolean) {
  return runAction(async () => {
    const admin = await requireAdminAction();
    if (archived) {
      const activeLevels = await db.englishLevel.count({ where: { templateId: id, status: "ACTIVE", deletedAt: null } });
      if (activeLevels) throw new ActionError("This template is used by an active level. Assign another template or deactivate the level first.");
    }
    await db.levelTemplate.update({ where: { id }, data: { status: archived ? "ARCHIVED" : "ACTIVE" } });
    await audit(admin.id, archived ? "template.archive" : "template.restore", "LevelTemplate", id);
    revalidateTemplates(id);
  }, archived ? "Template archived." : "Template restored.");
}

/** Start editing: copies a (published) version into a new DRAFT. Only one draft per template. */
export async function createDraftVersionAction(templateId: string, fromVersionId: string) {
  return runAction(async () => {
    const admin = await requireAdminAction();
    const existing = await db.templateVersion.findFirst({ where: { templateId, status: "DRAFT" } });
    if (existing) return existing.id;
    const from = await db.templateVersion.findFirst({ where: { id: fromVersionId, templateId } });
    if (!from) throw new ActionError("Version not found.");
    const v = await db.$transaction((tx) => copyVersion(tx, from.id, templateId, `Draft based on v${from.version}`));
    await audit(admin.id, "template.draft", "TemplateVersion", v.id, { templateId, from: from.version });
    revalidateTemplates(templateId);
    return v.id;
  }, "Draft created. Published versions stay unchanged.");
}

const sectionSchema = z.object({
  key: z.string().max(40).optional().nullable(),
  type: z.enum(SECTION_TYPES),
  title: z.string().trim().min(1, "Section title is required").max(120),
  description: z.string().trim().max(500).optional().nullable(),
  cellCount: z.coerce.number().int(),
  rows: z.coerce.number().int(),
  columns: z.coerce.number().int(),
  numberingStart: z.coerce.number().int(),
  labelFormat: z.string().trim().min(1).max(40),
  intervals: z.array(z.coerce.number().int()).max(10).optional().nullable(),
  completionPercent: z.coerce.number().int(),
});

const draftSchema = z.object({
  versionId: z.string().uuid(),
  notes: z.string().trim().max(1000).optional().nullable(),
  sections: z.array(sectionSchema).min(1).max(20),
  rules: z.array(z.string().trim().max(300)).max(20),
});

export async function saveDraftAction(input: z.input<typeof draftSchema>) {
  return runAction(async () => {
    const admin = await requireAdminAction();
    const data = draftSchema.parse(input);
    const version = await db.templateVersion.findUnique({ where: { id: data.versionId } });
    if (!version) throw new ActionError("Version not found.");
    await db.$transaction(
      async (tx) => {
        await writeDraft(tx, data.versionId, data.sections, data.rules);
        await tx.templateVersion.update({ where: { id: data.versionId }, data: { notes: data.notes || null } });
      },
      { timeout: 30_000 },
    );
    const cells = data.sections.reduce((a, s) => a + (s.rows > 1 ? s.rows * s.columns : s.cellCount), 0);
    await audit(admin.id, "template.saveDraft", "TemplateVersion", data.versionId, { sections: data.sections.length, cells });
    revalidateTemplates(version.templateId);
  }, "Draft saved.");
}

export async function discardDraftAction(versionId: string) {
  return runAction(async () => {
    const admin = await requireAdminAction();
    const v = await db.templateVersion.findUnique({ where: { id: versionId }, include: { _count: { select: { enrollments: true } } } });
    if (!v || v.status !== "DRAFT") throw new ActionError("Only drafts can be discarded.");
    if (v._count.enrollments) throw new ActionError("This version has enrollments.");
    const versions = await db.templateVersion.count({ where: { templateId: v.templateId } });
    if (versions <= 1) throw new ActionError("This is the template's only version. Archive the template instead.");
    await db.templateVersion.delete({ where: { id: versionId } });
    await audit(admin.id, "template.discardDraft", "TemplateVersion", versionId);
    revalidateTemplates(v.templateId);
  }, "Draft discarded.");
}

/**
 * Publish a draft. It becomes immutable. Older published versions are retired (still pinned by existing
 * enrollments). With applyToLevels, levels using this template give the new version to NEW enrollments.
 */
export async function publishVersionAction(versionId: string, applyToLevels: boolean) {
  return runAction(async () => {
    const admin = await requireAdminAction();
    const v = await db.templateVersion.findUnique({ where: { id: versionId }, include: { _count: { select: { sections: true } } } });
    if (!v || v.status !== "DRAFT") throw new ActionError("Only drafts can be published.");
    if (!v._count.sections) throw new ActionError("Add at least one section before publishing.");
    const updatedLevels = await db.$transaction(async (tx) => {
      await tx.templateVersion.updateMany({ where: { templateId: v.templateId, status: "PUBLISHED" }, data: { status: "RETIRED" } });
      await tx.templateVersion.update({ where: { id: v.id }, data: { status: "PUBLISHED", publishedAt: new Date() } });
      if (!applyToLevels) return 0;
      const res = await tx.englishLevel.updateMany({ where: { templateId: v.templateId, deletedAt: null }, data: { publishedVersionId: v.id } });
      return res.count;
    });
    await audit(admin.id, "template.publish", "TemplateVersion", v.id, { templateId: v.templateId, version: v.version, appliedToLevels: updatedLevels });
    revalidateTemplates(v.templateId);
    return updatedLevels;
  }, "Version published.");
}
