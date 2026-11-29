"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { ActionError, runAction } from "@/lib/action";
import { audit, requireAdminAction } from "@/lib/dal/context";
import { notify } from "@/features/notifications/service";
import { createAccount, resetToTempPassword } from "@/features/accounts/service";

// Admins manage accounts and level access only. Personal study records are never modified here.

function revalidateUsers(userId?: string) {
  revalidatePath("/admin/users");
  if (userId) revalidatePath(`/admin/users/${userId}`);
  revalidatePath("/admin/enrollments");
  revalidatePath("/admin");
}

export async function setUserActiveAction(userId: string, active: boolean) {
  return runAction(async () => {
    const admin = await requireAdminAction();
    if (userId === admin.id) throw new ActionError("You cannot deactivate your own account.");
    const user = await db.user.findUnique({ where: { id: userId } });
    if (!user) throw new ActionError("User not found.");
    if (!active && user.role === "ADMIN") {
      const admins = await db.user.count({ where: { role: "ADMIN", isActive: true } });
      if (admins <= 1) throw new ActionError("At least one active administrator is required.");
    }
    await db.$transaction([
      db.user.update({ where: { id: userId }, data: { isActive: active } }),
      ...(active ? [] : [db.authSession.deleteMany({ where: { userId } })]),
    ]);
    await audit(admin.id, active ? "user.activate" : "user.deactivate", "User", userId, { email: user.email });
    revalidateUsers(userId);
  }, active ? "Account activated." : "Account deactivated and signed out.");
}

export async function setUserRoleAction(userId: string, role: "USER" | "TEACHER" | "ADMIN") {
  return runAction(async () => {
    const admin = await requireAdminAction();
    const r = z.enum(["USER", "TEACHER", "ADMIN"]).parse(role);
    if (userId === admin.id) throw new ActionError("You cannot change your own role.");
    const user = await db.user.findUnique({ where: { id: userId } });
    if (!user) throw new ActionError("User not found.");
    if (user.role === "ADMIN" && r !== "ADMIN") {
      const admins = await db.user.count({ where: { role: "ADMIN", isActive: true } });
      if (admins <= 1) throw new ActionError("At least one active administrator is required.");
    }
    if (r === "USER") {
      const owned = await db.classroom.count({ where: { teacherId: userId } });
      if (owned) throw new ActionError(`This person teaches ${owned} class(es). Assign them to another teacher first.`);
    }
    await db.user.update({ where: { id: userId }, data: { role: r } });
    await audit(admin.id, "user.role", "User", userId, { email: user.email, role: r });
    revalidateUsers(userId);
  }, "Role updated.");
}

/** Create an account (self-registration is disabled). Returns the temporary password once. */
export async function createUserAccountAction(input: { fullName: string; email: string; role: "USER" | "TEACHER" | "ADMIN" }) {
  return runAction(async () => {
    const admin = await requireAdminAction();
    const role = z.enum(["USER", "TEACHER", "ADMIN"]).parse(input.role);
    const { user, tempPassword } = await createAccount({ fullName: input.fullName, email: input.email }, role, admin.id);
    await audit(admin.id, "user.create", "User", user.id, { email: user.email, role });
    revalidateUsers();
    return { email: user.email, tempPassword };
  }, "Account created.");
}

export async function resetUserPasswordAction(userId: string) {
  return runAction(async () => {
    const admin = await requireAdminAction();
    if (userId === admin.id) throw new ActionError("Change your own password in Settings.");
    const user = await db.user.findUnique({ where: { id: userId } });
    if (!user) throw new ActionError("User not found.");
    const tempPassword = await resetToTempPassword(userId);
    await audit(admin.id, "user.password.reset", "User", userId, { email: user.email });
    revalidateUsers(userId);
    return { email: user.email, tempPassword };
  }, "Temporary password issued.");
}

// ── Enrollments ─────────────────────────────────────────────

export async function assignLevelAction(input: { userId: string; levelId: string }) {
  return runAction(async () => {
    const admin = await requireAdminAction();
    const data = z.object({ userId: z.string().uuid(), levelId: z.string().uuid() }).parse(input);
    const [user, level] = await Promise.all([
      db.user.findUnique({ where: { id: data.userId } }),
      db.englishLevel.findFirst({ where: { id: data.levelId, deletedAt: null } }),
    ]);
    if (!user) throw new ActionError("User not found.");
    if (!level) throw new ActionError("Level not found.");
    if (level.status === "ARCHIVED") throw new ActionError("Archived levels cannot be assigned.");
    if (!level.publishedVersionId) throw new ActionError(`${level.code} has no published tracking sheet yet. Publish its template first.`);
    const existing = await db.userLevelEnrollment.findUnique({ where: { userId_levelId: { userId: user.id, levelId: level.id } } });
    if (existing && existing.status !== "REVOKED") throw new ActionError("This user is already enrolled in that level.");
    const enrollment = existing
      ? await db.userLevelEnrollment.update({
          where: { id: existing.id },
          data: { status: existing.completedAt ? "COMPLETED" : "ACTIVE", revokedAt: null, assignedById: admin.id },
        })
      : await db.userLevelEnrollment.create({
          data: { userId: user.id, levelId: level.id, templateVersionId: level.publishedVersionId, assignedById: admin.id },
        });
    await notify(user.id, { type: "LEVEL", title: `You now have access to ${level.name}`, body: "Open My English Levels to switch to it.", href: "/levels" });
    await audit(admin.id, existing ? "enrollment.restore" : "enrollment.assign", "UserLevelEnrollment", enrollment.id, { user: user.email, level: level.code });
    revalidateUsers(user.id);
  }, "Level assigned.");
}

/** Remove access. The enrollment and all its learning data are kept and can be restored. */
export async function revokeEnrollmentAction(enrollmentId: string) {
  return runAction(async () => {
    const admin = await requireAdminAction();
    const e = await db.userLevelEnrollment.findUnique({ where: { id: enrollmentId }, include: { level: true, user: true } });
    if (!e) throw new ActionError("Enrollment not found.");
    if (e.status === "REVOKED") throw new ActionError("Access was already removed.");
    await db.userLevelEnrollment.update({ where: { id: e.id }, data: { status: "REVOKED", revokedAt: new Date() } });
    await audit(admin.id, "enrollment.revoke", "UserLevelEnrollment", e.id, { user: e.user.email, level: e.level.code });
    revalidateUsers(e.userId);
  }, "Access removed. Learning data is preserved.");
}

export async function restoreEnrollmentAction(enrollmentId: string) {
  return runAction(async () => {
    const admin = await requireAdminAction();
    const e = await db.userLevelEnrollment.findUnique({ where: { id: enrollmentId }, include: { level: true, user: true } });
    if (!e) throw new ActionError("Enrollment not found.");
    if (e.status !== "REVOKED") throw new ActionError("This enrollment is active.");
    await db.userLevelEnrollment.update({ where: { id: e.id }, data: { status: e.completedAt ? "COMPLETED" : "ACTIVE", revokedAt: null } });
    await notify(e.userId, { type: "LEVEL", title: `Access to ${e.level.name} restored`, body: "Your previous progress is still there.", href: "/levels" });
    await audit(admin.id, "enrollment.restore", "UserLevelEnrollment", e.id, { user: e.user.email, level: e.level.code });
    revalidateUsers(e.userId);
  }, "Access restored.");
}
