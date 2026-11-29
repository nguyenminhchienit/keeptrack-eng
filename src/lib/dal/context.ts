import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getSessionUser, type SessionUser } from "@/lib/auth/session";
import { ActionError } from "@/lib/action";
import { homeForRole } from "@/lib/constants";

/**
 * Authorization layer (SQLite stand-in for Postgres RLS).
 * Every server action and data loader must obtain the user through these helpers
 * and scope all queries by user.id / enrollment.id. Never trust ids from the client
 * without re-checking ownership via the `own*` helpers below.
 */

export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return user;
}

/** For server actions: throws a serialisable error instead of redirecting. */
export async function requireUserAction(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) throw new ActionError("Your session has expired. Please sign in again.");
  return user;
}

/** Learner-only pages (the tracking workspace). Staff are sent to their own home page. */
export async function requireLearner(): Promise<SessionUser> {
  const user = await requireUser();
  if (user.role !== "USER") redirect(homeForRole(user.role));
  return user;
}

export async function requireAdmin(): Promise<SessionUser> {
  const user = await requireUser();
  if (user.role !== "ADMIN") redirect(homeForRole(user.role));
  return user;
}

export async function requireAdminAction(): Promise<SessionUser> {
  const user = await requireUserAction();
  if (user.role !== "ADMIN") throw new ActionError("Administrator permission required.");
  return user;
}

/** Teachers and administrators (class management, learner accounts). */
export async function requireTeacher(): Promise<SessionUser> {
  const user = await requireUser();
  if (user.role !== "TEACHER" && user.role !== "ADMIN") redirect(homeForRole(user.role));
  return user;
}

export async function requireTeacherAction(): Promise<SessionUser> {
  const user = await requireUserAction();
  if (user.role !== "TEACHER" && user.role !== "ADMIN") throw new ActionError("Teacher or administrator permission required.");
  return user;
}

const enrollmentInclude = {
  level: true,
  templateVersion: {
    include: {
      template: true,
      sections: { orderBy: { displayOrder: "asc" as const } },
      rules: { orderBy: { displayOrder: "asc" as const } },
    },
  },
};

/** A specific user's enrollment in a level, with its template (for staff read-only views). */
export async function loadEnrollmentWithTemplate(userId: string, levelId: string) {
  return db.userLevelEnrollment.findUnique({ where: { userId_levelId: { userId, levelId } }, include: enrollmentInclude });
}

/** Auto-enroll a user in the default level if they have no enrollments at all. */
export async function ensureDefaultEnrollment(userId: string) {
  const count = await db.userLevelEnrollment.count({ where: { userId } });
  if (count > 0) return;
  const level = await db.englishLevel.findFirst({
    where: { isDefault: true, status: "ACTIVE", deletedAt: null, publishedVersionId: { not: null } },
  });
  if (!level?.publishedVersionId) return;
  const enrollment = await db.userLevelEnrollment.create({
    data: { userId, levelId: level.id, templateVersionId: level.publishedVersionId },
  });
  await db.profile.update({ where: { userId }, data: { currentEnrollmentId: enrollment.id } });
}

/** The user plus their currently selected level enrollment (null if they have no access to any level). */
export const getLearningContext = cache(async () => {
  const user = await requireUser();
  // Only learners track progress, so only they get a level automatically.
  if (user.role === "USER") await ensureDefaultEnrollment(user.id);
  const enrollments = await db.userLevelEnrollment.findMany({
    where: { userId: user.id, status: { not: "REVOKED" } },
    include: enrollmentInclude,
    orderBy: { level: { displayOrder: "asc" } },
  });
  let current = enrollments.find((e) => e.id === user.profile?.currentEnrollmentId) ?? null;
  if (!current) {
    current = enrollments.find((e) => e.status === "ACTIVE") ?? enrollments[0] ?? null;
    if (current && user.profile) {
      await db.profile.update({ where: { userId: user.id }, data: { currentEnrollmentId: current.id } });
    }
  }
  const settings = user.settings ?? (await db.userSettings.create({ data: { userId: user.id } }));
  return { user, settings, enrollments, enrollment: current, timezone: settings.timezone };
});

export type LearningContext = Awaited<ReturnType<typeof getLearningContext>>;
export type EnrollmentWithTemplate = NonNullable<LearningContext["enrollment"]>;

/** Same as getLearningContext, but for actions: requires an active enrollment. */
export async function requireEnrollmentAction() {
  const user = await requireUserAction();
  if (user.role !== "USER") throw new ActionError("Progress tracking is for learner accounts.");
  const ctx = await getLearningContext();
  if (ctx.user.id !== user.id || !ctx.enrollment) throw new ActionError("Select an English level first.");
  return ctx as LearningContext & { enrollment: EnrollmentWithTemplate };
}

// ── Ownership guards ────────────────────────────────────────

export async function ownEnrollment(userId: string, enrollmentId: string) {
  const e = await db.userLevelEnrollment.findFirst({ where: { id: enrollmentId, userId, status: { not: "REVOKED" } } });
  if (!e) throw new ActionError("Level enrollment not found.");
  return e;
}

export async function audit(actorId: string | null, action: string, entity: string, entityId?: string, details?: unknown) {
  await db.auditLog.create({
    data: { actorId, action, entity, entityId, details: details === undefined ? null : JSON.stringify(details) },
  });
}
