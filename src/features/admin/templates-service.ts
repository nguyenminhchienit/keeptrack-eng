import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { generateCells, normaliseSection, type SectionDefinition } from "@/lib/templates/cells";
import { SECTION_TYPES, UNIQUE_SECTION_TYPES, type SectionType } from "@/lib/constants";
import { ActionError } from "@/lib/action";
import { parseJson } from "@/lib/utils";

type Tx = Prisma.TransactionClient;

/**
 * Deep-copy a template version (sections, numbered items and rules) into `targetTemplateId`
 * as a new DRAFT version. The source is never modified.
 */
export async function copyVersion(tx: Tx, sourceVersionId: string, targetTemplateId: string, notes?: string) {
  const source = await tx.templateVersion.findUnique({
    where: { id: sourceVersionId },
    include: { sections: { include: { items: true }, orderBy: { displayOrder: "asc" } }, rules: { orderBy: { displayOrder: "asc" } } },
  });
  if (!source) throw new ActionError("Source template version not found.");
  const max = await tx.templateVersion.aggregate({ where: { templateId: targetTemplateId }, _max: { version: true } });
  const version = await tx.templateVersion.create({
    data: {
      templateId: targetTemplateId,
      version: (max._max.version ?? 0) + 1,
      status: "DRAFT",
      notes: notes ?? `Copied from version ${source.version}`,
      rules: { create: source.rules.map((r) => ({ text: r.text, displayOrder: r.displayOrder })) },
    },
  });
  for (const s of source.sections) {
    await tx.templateSection.create({
      data: {
        versionId: version.id,
        key: s.key,
        type: s.type,
        title: s.title,
        description: s.description,
        displayOrder: s.displayOrder,
        cellCount: s.cellCount,
        rows: s.rows,
        columns: s.columns,
        numberingStart: s.numberingStart,
        labelFormat: s.labelFormat,
        config: s.config,
        completionPercent: s.completionPercent,
        items: { create: s.items.map((i) => ({ number: i.number, row: i.row, position: i.position, label: i.label })) },
      },
    });
  }
  return version;
}

/** The newest version of a template, preferring the latest published one. */
export async function latestVersion(templateId: string, tx: Tx | typeof db = db) {
  const published = await tx.templateVersion.findFirst({ where: { templateId, status: "PUBLISHED" }, orderBy: { version: "desc" } });
  return published ?? (await tx.templateVersion.findFirst({ where: { templateId }, orderBy: { version: "desc" } }));
}

export interface DraftSectionInput {
  key?: string | null;
  type: SectionType;
  title: string;
  description?: string | null;
  cellCount: number;
  rows: number;
  columns: number;
  numberingStart: number;
  labelFormat: string;
  intervals?: number[] | null;
  completionPercent: number;
}

function slugify(s: string) {
  return (
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "section"
  );
}

export function validateSections(sections: DraftSectionInput[]) {
  if (!sections.length) throw new ActionError("A template needs at least one section.");
  if (sections.length > 20) throw new ActionError("A template can have at most 20 sections.");
  const seen = new Set<string>();
  for (const s of sections) {
    if (!(SECTION_TYPES as readonly string[]).includes(s.type)) throw new ActionError(`Unknown section type ${s.type}.`);
    if (UNIQUE_SECTION_TYPES.includes(s.type)) {
      if (seen.has(s.type)) throw new ActionError(`Only one ${s.type.replace("_", " ").toLowerCase()} section is allowed per template.`);
      seen.add(s.type);
    }
    if (!s.title.trim()) throw new ActionError("Every section needs a title.");
    if (s.rows < 1 || s.rows > 10) throw new ActionError(`"${s.title}": rows must be between 1 and 10.`);
    if (s.columns < 1 || s.columns > 40) throw new ActionError(`"${s.title}": columns must be between 1 and 40.`);
    const count = s.rows > 1 ? s.rows * s.columns : s.cellCount;
    if (count < 1 || count > 500) throw new ActionError(`"${s.title}": cell count must be between 1 and 500.`);
    if (s.rows > 1 && s.cellCount !== s.rows * s.columns) throw new ActionError(`"${s.title}": for grids, cells must equal rows × columns (${s.rows * s.columns}).`);
    if (s.numberingStart < 0 || s.numberingStart > 10000) throw new ActionError(`"${s.title}": invalid numbering start.`);
    if (!s.labelFormat.includes("{n}")) throw new ActionError(`"${s.title}": label format must include {n}.`);
    if (s.completionPercent < 1 || s.completionPercent > 100) throw new ActionError(`"${s.title}": completion % must be 1–100.`);
    if (s.type === "SPACED_REPETITION" && s.intervals && s.intervals.some((d) => !Number.isInteger(d) || d < 1 || d > 365)) {
      throw new ActionError(`"${s.title}": intervals must be whole days between 1 and 365.`);
    }
  }
}

/** Replace all sections/items/rules of a DRAFT version. Drafts never have enrollments, so items can be regenerated. */
export async function writeDraft(tx: Tx, versionId: string, sections: DraftSectionInput[], rules: string[]) {
  const version = await tx.templateVersion.findUnique({ where: { id: versionId }, include: { _count: { select: { enrollments: true } } } });
  if (!version) throw new ActionError("Version not found.");
  if (version.status !== "DRAFT") throw new ActionError("Published versions are immutable. Create a new draft to make changes.");
  if (version._count.enrollments > 0) throw new ActionError("This version already has enrollments and cannot be changed.");
  validateSections(sections);

  // Keep existing keys stable (e.g. "units" links a course); generate unique keys for new sections.
  const used = new Set<string>();
  const keyed = sections.map((s) => {
    let key = s.key?.trim() ? slugify(s.key) : slugify(s.title);
    const base = key;
    let i = 2;
    while (used.has(key)) key = `${base}-${i++}`;
    used.add(key);
    return { ...s, key };
  });

  await tx.templateSection.deleteMany({ where: { versionId } });
  await tx.learningRule.deleteMany({ where: { versionId } });

  for (const [idx, s] of keyed.entries()) {
    const def: SectionDefinition = normaliseSection({
      key: s.key,
      type: s.type,
      title: s.title.trim(),
      description: s.description?.trim() || null,
      displayOrder: idx + 1,
      cellCount: s.cellCount,
      rows: s.rows,
      columns: s.columns,
      numberingStart: s.numberingStart,
      labelFormat: s.labelFormat,
      config: s.type === "SPACED_REPETITION" ? { intervals: s.intervals?.length ? s.intervals : [1, 3, 7] } : {},
      completionPercent: s.completionPercent,
    });
    const cells = generateCells(def);
    await tx.templateSection.create({
      data: {
        versionId,
        key: def.key,
        type: def.type,
        title: def.title,
        description: def.description,
        displayOrder: def.displayOrder,
        cellCount: cells.length,
        rows: def.rows,
        columns: def.columns,
        numberingStart: def.numberingStart,
        labelFormat: def.labelFormat,
        config: JSON.stringify(def.config ?? {}),
        completionPercent: def.completionPercent ?? 100,
        items: { create: cells },
      },
    });
  }
  const cleanRules = rules.map((r) => r.trim()).filter(Boolean);
  if (cleanRules.length) {
    await tx.learningRule.createMany({ data: cleanRules.map((text, i) => ({ versionId, text, displayOrder: i + 1 })) });
  }
}

export function sectionIntervals(config: string): number[] {
  return parseJson<{ intervals?: number[] }>(config, {}).intervals ?? [1, 3, 7];
}
