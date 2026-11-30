import Link from "next/link";
import { format } from "date-fns";
import { UserCheck } from "lucide-react";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/dal/context";
import { Badge, EmptyState, PageHeader, Table, TBody, TD, TH, THead, TR } from "@/components/ui/misc";
import { AssignLevelForm, EnrollmentRowActions } from "@/components/admin/enrollments-manager";
import { UrlFilters } from "@/components/admin/user-actions";

export const metadata = { title: "User Enrollments" };

export default async function AdminEnrollmentsPage({ searchParams }: { searchParams: Promise<{ level?: string; status?: string; user?: string; q?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const q = sp.q?.trim();
  const where: Prisma.UserLevelEnrollmentWhereInput = {
    ...(sp.level ? { levelId: sp.level } : {}),
    ...(sp.status && ["ACTIVE", "COMPLETED", "REVOKED"].includes(sp.status) ? { status: sp.status } : {}),
    ...(sp.user ? { userId: sp.user } : {}),
    ...(q ? { user: { OR: [{ email: { contains: q } }, { profile: { fullName: { contains: q } } }] } } : {}),
  };
  const [enrollments, users, levels] = await Promise.all([
    db.userLevelEnrollment.findMany({
      where,
      orderBy: { updatedAt: "desc" },
      take: 300,
      include: { user: { include: { profile: true } }, level: true, templateVersion: true },
    }),
    db.user.findMany({ orderBy: { email: "asc" }, include: { profile: true }, take: 1000 }),
    db.englishLevel.findMany({ where: { deletedAt: null }, orderBy: { displayOrder: "asc" } }),
  ]);
  const assigners = await db.user.findMany({
    where: { id: { in: enrollments.map((e) => e.assignedById).filter((x): x is string => !!x) } },
    select: { id: true, email: true },
  });
  const assignerEmail = new Map(assigners.map((a) => [a.id, a.email]));

  return (
    <div>
      <PageHeader title="User Enrollments" description="Grant or remove level access. Removing access never deletes a learner's data." />
      <AssignLevelForm
        users={users.map((u) => ({ id: u.id, label: `${u.profile?.fullName ?? u.email} — ${u.email}` }))}
        levels={levels.map((l) => ({
          id: l.id,
          label: `${l.code} — ${l.name}${!l.publishedVersionId ? " (not published)" : l.status === "ARCHIVED" ? " (archived)" : l.status === "INACTIVE" ? " (inactive)" : ""}`,
          disabled: !l.publishedVersionId || l.status === "ARCHIVED",
        }))}
        defaultUserId={sp.user}
        defaultLevelId={sp.level}
      />
      <div className="mt-6">
        <UrlFilters
          searchPlaceholder="Filter by learner…"
          fields={[
            { name: "level", label: "Level", options: [{ value: "", label: "All levels" }, ...levels.map((l) => ({ value: l.id, label: l.code }))] },
            {
              name: "status",
              label: "Status",
              options: [
                { value: "", label: "All statuses" },
                { value: "ACTIVE", label: "Active" },
                { value: "COMPLETED", label: "Completed" },
                { value: "REVOKED", label: "Access removed" },
              ],
            },
          ]}
        />
      </div>
      {enrollments.length === 0 ? (
        <EmptyState icon={UserCheck} title="No enrollments match" />
      ) : (
        <div className="rounded-xl border bg-card">
          <Table>
            <THead>
              <TR>
                <TH>Learner</TH>
                <TH>Level</TH>
                <TH className="hidden sm:table-cell">Status</TH>
                <TH className="hidden md:table-cell">Enrolled</TH>
                <TH className="hidden lg:table-cell">Granted by</TH>
                <TH className="text-right">Access</TH>
              </TR>
            </THead>
            <TBody>
              {enrollments.map((e) => (
                <TR key={e.id}>
                  <TD>
                    <Link href={`/admin/users/${e.userId}`} className="font-medium hover:text-primary">
                      {e.user.profile?.fullName ?? e.user.email}
                    </Link>
                    <span className="block text-xs text-muted-foreground">{e.user.email}</span>
                  </TD>
                  <TD>
                    <Badge>{e.level.code}</Badge> <span className="text-xs text-muted-foreground">v{e.templateVersion.version}</span>
                  </TD>
                  <TD className="hidden sm:table-cell">
                    <Badge variant={e.status === "COMPLETED" ? "success" : e.status === "REVOKED" ? "destructive" : "default"}>
                      {e.status === "REVOKED" ? "access removed" : e.status.toLowerCase()}
                    </Badge>
                  </TD>
                  <TD className="hidden text-xs text-muted-foreground md:table-cell">
                    {format(e.enrolledAt, "MMM d, yyyy")}
                    {e.completedAt && <span className="block">Completed {format(e.completedAt, "MMM d, yyyy")}</span>}
                    {e.revokedAt && <span className="block">Removed {format(e.revokedAt, "MMM d, yyyy")}</span>}
                  </TD>
                  <TD className="hidden text-xs text-muted-foreground lg:table-cell">{e.assignedById ? assignerEmail.get(e.assignedById) ?? "Administrator" : "Self / default"}</TD>
                  <TD className="text-right">
                    <EnrollmentRowActions enrollmentId={e.id} status={e.status} />
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </div>
      )}
    </div>
  );
}
