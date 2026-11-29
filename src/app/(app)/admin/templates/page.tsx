import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/dal/context";
import { PageHeader } from "@/components/ui/misc";
import { TemplatesList, type TemplateRow } from "@/components/admin/templates-list";

export const metadata = { title: "Level Templates" };

export default async function AdminTemplatesPage() {
  await requireAdmin();
  const templates = await db.levelTemplate.findMany({
    orderBy: [{ status: "asc" }, { createdAt: "asc" }],
    include: {
      versions: {
        orderBy: { version: "desc" },
        include: { sections: { select: { cellCount: true } }, _count: { select: { enrollments: true } } },
      },
      levels: { where: { deletedAt: null }, select: { code: true } },
    },
  });
  const rows: TemplateRow[] = templates.map((t) => {
    const pub = t.versions.find((v) => v.status === "PUBLISHED");
    return {
      id: t.id,
      name: t.name,
      description: t.description,
      status: t.status,
      createdAt: t.createdAt.toISOString(),
      versions: t.versions.length,
      published: pub ? { version: pub.version, sections: pub.sections.length, cells: pub.sections.reduce((a, s) => a + s.cellCount, 0) } : null,
      hasDraft: t.versions.some((v) => v.status === "DRAFT"),
      levels: t.levels.map((l) => l.code),
      enrollments: t.versions.reduce((a, v) => a + v._count.enrollments, 0),
    };
  });
  return (
    <div>
      <PageHeader
        title="Level Templates"
        description="Versioned tracking-sheet structures. Published versions are immutable, so learners' history is never rewritten."
      />
      <TemplatesList rows={rows} />
    </div>
  );
}
