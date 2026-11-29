import Link from "next/link";
import { notFound } from "next/navigation";
import { format } from "date-fns";
import { ArrowLeft } from "lucide-react";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/dal/context";
import { Badge, PageHeader } from "@/components/ui/misc";
import { TemplateEditor, type EditorSection } from "@/components/admin/template-editor";
import { CreateDraftButton, TemplateHeaderActions } from "@/components/admin/template-header";
import { sectionIntervals } from "@/features/admin/templates-service";
import { cn } from "@/lib/utils";
import type { SectionType } from "@/lib/constants";

export const metadata = { title: "Template editor" };

const VERSION_BADGE: Record<string, "warning" | "success" | "outline"> = { DRAFT: "warning", PUBLISHED: "success", RETIRED: "outline" };

export default async function TemplateEditorPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ version?: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const { version: versionParam } = await searchParams;
  const template = await db.levelTemplate.findUnique({
    where: { id },
    include: {
      versions: { orderBy: { version: "desc" }, include: { _count: { select: { enrollments: true, levelsUsing: true } }, sections: { select: { cellCount: true } } } },
      levels: { where: { deletedAt: null }, select: { code: true, name: true } },
    },
  });
  if (!template) notFound();
  const draft = template.versions.find((v) => v.status === "DRAFT") ?? null;
  const selected =
    template.versions.find((v) => v.id === versionParam) ?? draft ?? template.versions.find((v) => v.status === "PUBLISHED") ?? template.versions[0];
  if (!selected) notFound();

  const version = await db.templateVersion.findUniqueOrThrow({
    where: { id: selected.id },
    include: { sections: { orderBy: { displayOrder: "asc" } }, rules: { orderBy: { displayOrder: "asc" } } },
  });
  const sections: EditorSection[] = version.sections.map((s) => ({
    uid: s.id,
    key: s.key,
    type: s.type as SectionType,
    title: s.title,
    description: s.description ?? "",
    cellCount: s.cellCount,
    rows: s.rows,
    columns: s.columns,
    numberingStart: s.numberingStart,
    labelFormat: s.labelFormat,
    intervals: s.type === "SPACED_REPETITION" ? sectionIntervals(s.config).join(", ") : "",
    completionPercent: s.completionPercent,
  }));
  const readOnly = version.status !== "DRAFT";

  return (
    <div>
      <Link href="/admin/templates" className="mb-3 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-3.5" /> All templates
      </Link>
      <PageHeader
        eyebrow={
          <div className="flex flex-wrap gap-1.5">
            <Badge variant={template.status === "ACTIVE" ? "success" : "outline"}>{template.status.toLowerCase()}</Badge>
            {template.levels.map((l) => (
              <Badge key={l.code} variant="secondary">
                {l.code}
              </Badge>
            ))}
          </div>
        }
        title={template.name}
        description={template.description ?? undefined}
        actions={<TemplateHeaderActions id={template.id} name={template.name} description={template.description ?? ""} status={template.status} />}
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-muted-foreground">Versions:</span>
        {template.versions.map((v) => (
          <Link
            key={v.id}
            href={`/admin/templates/${template.id}?version=${v.id}`}
            className={cn(
              "flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs transition hover:bg-accent",
              v.id === selected.id && "border-primary bg-primary/5 text-primary",
            )}
            title={`${v.sections.reduce((a, s) => a + s.cellCount, 0)} cells · ${v._count.enrollments} enrollments${v.publishedAt ? ` · published ${format(v.publishedAt, "MMM d, yyyy")}` : ""}`}
          >
            <span className="font-semibold">v{v.version}</span>
            <Badge variant={VERSION_BADGE[v.status] ?? "outline"}>{v.status.toLowerCase()}</Badge>
            <span className="text-muted-foreground">{v._count.enrollments} enrolled</span>
          </Link>
        ))}
        {readOnly && (
          <div className="ml-auto">
            <CreateDraftButton templateId={template.id} fromVersionId={version.id} existingDraftId={draft?.id ?? null} />
          </div>
        )}
      </div>

      <TemplateEditor
        key={version.id + version.updatedAt.toISOString()}
        versionId={version.id}
        version={version.version}
        readOnly={readOnly}
        initialSections={sections}
        initialRules={version.rules.map((r) => r.text)}
        initialNotes={version.notes ?? ""}
        levelsUsingTemplate={template.levels}
      />
    </div>
  );
}
