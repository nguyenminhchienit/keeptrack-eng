import Link from "next/link";
import { formatDistanceToNow } from "date-fns";
import { Users } from "lucide-react";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/dal/context";
import { Badge, EmptyState, PageHeader, Table, TBody, TD, TH, THead, TR } from "@/components/ui/misc";
import { Avatar } from "@/components/ui/primitives";
import { CreateUserButton, UrlFilters, UserRowActions } from "@/components/admin/user-actions";
import { ROLE_LABELS, type Role } from "@/lib/constants";

export const metadata = { title: "User Management" };

export default async function AdminUsersPage({ searchParams }: { searchParams: Promise<{ q?: string; role?: string; status?: string }> }) {
  const admin = await requireAdmin();
  const sp = await searchParams;
  const q = sp.q?.trim();
  const where: Prisma.UserWhereInput = {
    ...(q ? { OR: [{ email: { contains: q } }, { profile: { fullName: { contains: q } } }, { profile: { className: { contains: q } } }] } : {}),
    ...(sp.role === "ADMIN" || sp.role === "USER" || sp.role === "TEACHER" ? { role: sp.role } : {}),
    ...(sp.status === "active" ? { isActive: true } : sp.status === "inactive" ? { isActive: false } : {}),
  };
  const users = await db.user.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: 200,
    include: { profile: true, enrollments: { include: { level: { select: { code: true } } } } },
  });
  return (
    <div>
      <PageHeader
        title="User Management"
        description="Accounts, roles and level access. Self-registration is disabled: accounts are created here or by teachers in My Classes. Study records are read-only."
        actions={<CreateUserButton />}
      />
      <UrlFilters
        searchPlaceholder="Search by name, email or class…"
        fields={[
          { name: "role", label: "Role", options: [{ value: "", label: "All roles" }, { value: "USER", label: "Learners" }, { value: "TEACHER", label: "Teachers" }, { value: "ADMIN", label: "Administrators" }] },
          { name: "status", label: "Status", options: [{ value: "", label: "All statuses" }, { value: "active", label: "Active" }, { value: "inactive", label: "Deactivated" }] },
        ]}
      />
      {users.length === 0 ? (
        <EmptyState icon={Users} title="No users found" description="Try a different search or filter." />
      ) : (
        <div className="rounded-xl border bg-card">
          <Table>
            <THead>
              <TR>
                <TH>User</TH>
                <TH className="hidden sm:table-cell">Role</TH>
                <TH className="hidden md:table-cell">Levels</TH>
                <TH className="hidden sm:table-cell">Last active</TH>
                <TH className="w-10" />
              </TR>
            </THead>
            <TBody>
              {users.map((u) => (
                <TR key={u.id} className={u.isActive ? undefined : "opacity-60"}>
                  <TD>
                    <Link href={`/admin/users/${u.id}`} className="flex items-center gap-2.5">
                      <Avatar name={u.profile?.fullName ?? u.email} src={u.profile?.avatarUrl} />
                      <span className="min-w-0">
                        <span className="flex items-center gap-1.5 font-medium">
                          {u.profile?.fullName ?? "—"}
                          {!u.isActive && <Badge variant="destructive">deactivated</Badge>}
                          {u.isDemo && <Badge variant="outline">demo</Badge>}
                        </span>
                        <span className="block max-w-[52vw] truncate text-xs text-muted-foreground sm:max-w-none">{u.email}</span>
                        <span className="mt-1 block sm:hidden">
                          <Badge variant={u.role === "ADMIN" ? "violet" : u.role === "TEACHER" ? "sky" : "secondary"}>{ROLE_LABELS[u.role as Role] ?? u.role}</Badge>
                        </span>
                      </span>
                    </Link>
                  </TD>
                  <TD className="hidden sm:table-cell">
                    <Badge variant={u.role === "ADMIN" ? "violet" : u.role === "TEACHER" ? "sky" : "secondary"}>{ROLE_LABELS[u.role as Role] ?? u.role}</Badge>
                    {u.mustChangePassword && (
                      <Badge variant="outline" className="ml-1">
                        temp password
                      </Badge>
                    )}
                  </TD>
                  <TD className="hidden md:table-cell">
                    <div className="flex flex-wrap gap-1">
                      {u.enrollments.length === 0 && <span className="text-xs text-muted-foreground">None</span>}
                      {u.enrollments.map((e) => (
                        <Badge key={e.id} variant={e.status === "COMPLETED" ? "success" : e.status === "REVOKED" ? "outline" : "default"} className={e.status === "REVOKED" ? "line-through" : undefined}>
                          {e.level.code}
                        </Badge>
                      ))}
                    </div>
                  </TD>
                  <TD className="hidden text-xs text-muted-foreground sm:table-cell">{u.lastActiveAt ? formatDistanceToNow(u.lastActiveAt, { addSuffix: true }) : "Never"}</TD>
                  <TD>
                    <UserRowActions userId={u.id} email={u.email} isActive={u.isActive} role={u.role} isSelf={u.id === admin.id} />
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </div>
      )}
      <p className="mt-3 text-xs text-muted-foreground">Showing {users.length} user(s){users.length === 200 ? " (first 200)" : ""}.</p>
    </div>
  );
}
