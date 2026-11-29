"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { ActionError, runAction } from "@/lib/action";
import { audit, requireTeacherAction } from "@/lib/dal/context";
import type { SessionUser } from "@/lib/auth/session";
import { notify } from "@/features/notifications/service";
import { createAccount, newAccountSchema, resetToTempPassword } from "@/features/accounts/service";
import { syncAssignmentsForMember } from "@/features/assignments/service";

// Only teachers (for their own classes) and administrators (for any class) can manage classrooms.
// Learners' personal study records are never modified here — only membership and level access.

const optText = (max: number) => z.string().trim().max(max).optional().nullable().transform((v) => (v ? v : null));

const classroomSchema = z.object({
  name: z.string().trim().min(2, "Enter a class name").max(80),
  description: optText(500),
  schedule: optText(120),
  levelId: z.string().uuid("Choose a level"),
  teacherId: z.string().uuid().optional().nullable(),
});
export type ClassroomInput = z.input<typeof classroomSchema>;

function revalidateClasses(id?: string) {
  revalidatePath("/classes");
  if (id) revalidatePath(`/classes/${id}`);
}

async function manageable(user: SessionUser, classroomId: string) {
  const c = await db.classroom.findUnique({ where: { id: classroomId }, include: { level: true, teacher: { include: { profile: true } } } });
  if (!c || (user.role !== "ADMIN" && c.teacherId !== user.id)) throw new ActionError("Class not found.");
  return c;
}

async function resolveTeacher(user: SessionUser, teacherId: string | null | undefined) {
  if (user.role !== "ADMIN" || !teacherId || teacherId === user.id) return user.id;
  const t = await db.user.findFirst({ where: { id: teacherId, role: { in: ["TEACHER", "ADMIN"] }, isActive: true } });
  if (!t) throw new ActionError("Choose an active teacher.");
  return t.id;
}

async function usableLevel(levelId: string) {
  const level = await db.englishLevel.findFirst({ where: { id: levelId, deletedAt: null } });
  if (!level || level.status !== "ACTIVE") throw new ActionError("Choose an active level.");
  if (!level.publishedVersionId) throw new ActionError(`${level.name} has no published Keep-Track Sheet yet.`);
  return level;
}

export async function createClassroomAction(input: ClassroomInput) {
  return runAction(async () => {
    const user = await requireTeacherAction();
    const data = classroomSchema.parse(input);
    await usableLevel(data.levelId);
    const c = await db.classroom.create({
      data: { name: data.name, description: data.description, schedule: data.schedule, levelId: data.levelId, teacherId: await resolveTeacher(user, data.teacherId) },
    });
    await audit(user.id, "classroom.create", "Classroom", c.id, { name: c.name });
    revalidateClasses();
    return c.id;
  }, "Class created.");
}

export async function updateClassroomAction(id: string, input: ClassroomInput) {
  return runAction(async () => {
    const user = await requireTeacherAction();
    const c = await manageable(user, id);
    const data = classroomSchema.parse(input);
    if (data.levelId !== c.levelId) {
      const members = await db.classroomMember.count({ where: { classroomId: c.id } });
      if (members) throw new ActionError("The level can't be changed once the class has members.");
      await usableLevel(data.levelId);
    }
    const teacherId = user.role === "ADMIN" ? await resolveTeacher(user, data.teacherId ?? c.teacherId) : c.teacherId;
    const teacher = await db.user.findUnique({ where: { id: teacherId }, include: { profile: true } });
    await db.$transaction([
      db.classroom.update({ where: { id: c.id }, data: { name: data.name, description: data.description, schedule: data.schedule, levelId: data.levelId, teacherId } }),
      // Keep learners' linked attendance classes labelled consistently.
      db.classGroup.updateMany({ where: { classroomId: c.id }, data: { name: data.name, schedule: data.schedule, teacher: teacher?.profile?.fullName ?? null } }),
    ]);
    await audit(user.id, "classroom.update", "Classroom", c.id, { name: data.name });
    revalidateClasses(c.id);
  }, "Class updated.");
}

/** Deletes the class and its memberships. Learners keep their attendance records and all study data. */
export async function deleteClassroomAction(id: string) {
  return runAction(async () => {
    const user = await requireTeacherAction();
    const c = await manageable(user, id);
    await db.classroom.delete({ where: { id: c.id } }); // ClassGroup.classroomId is set to null by the FK
    await audit(user.id, "classroom.delete", "Classroom", c.id, { name: c.name });
    revalidateClasses();
  }, "Class deleted. Learners keep their progress.");
}

/**
 * Add a learner to a class:
 * 1. membership, 2. access to the class level (restored if previously removed),
 * 3. an attendance class linked to this classroom (primary on the sheet when the learner has no records yet).
 */
async function addMember(actor: SessionUser, classroom: Awaited<ReturnType<typeof manageable>>, userId: string) {
  const level = await usableLevel(classroom.levelId);
  const existingMember = await db.classroomMember.findUnique({ where: { classroomId_userId: { classroomId: classroom.id, userId } } });
  if (existingMember) throw new ActionError("This learner is already in the class.");

  await db.classroomMember.create({ data: { classroomId: classroom.id, userId, addedById: actor.id } });

  let enrollment = await db.userLevelEnrollment.findUnique({ where: { userId_levelId: { userId, levelId: level.id } } });
  if (!enrollment) {
    enrollment = await db.userLevelEnrollment.create({ data: { userId, levelId: level.id, templateVersionId: level.publishedVersionId!, assignedById: actor.id } });
  } else if (enrollment.status === "REVOKED") {
    enrollment = await db.userLevelEnrollment.update({
      where: { id: enrollment.id },
      data: { status: enrollment.completedAt ? "COMPLETED" : "ACTIVE", revokedAt: null, assignedById: actor.id },
    });
  }

  const profile = await db.profile.findUnique({ where: { userId } });
  if (profile && (!profile.currentEnrollmentId || !profile.className)) {
    await db.profile.update({
      where: { userId },
      data: { currentEnrollmentId: profile.currentEnrollmentId ?? enrollment.id, className: profile.className || classroom.name },
    });
  }

  const section = await db.templateSection.findFirst({ where: { versionId: enrollment.templateVersionId, type: "ATTENDANCE" } });
  const totalSessions = section?.cellCount ?? 36;
  const labels = { name: classroom.name, schedule: classroom.schedule, teacher: classroom.teacher.profile?.fullName ?? null, classroomId: classroom.id };
  const linked = await db.classGroup.findFirst({ where: { userId, enrollmentId: enrollment.id, classroomId: classroom.id } });
  if (!linked) {
    const primary = await db.classGroup.findFirst({ where: { userId, enrollmentId: enrollment.id, isPrimary: true }, include: { _count: { select: { records: true } } } });
    if (primary && !primary.classroomId && primary._count.records === 0) {
      // Replace the empty auto-created class so the sheet shows the real class.
      await db.classGroup.update({ where: { id: primary.id }, data: labels });
    } else {
      await db.classGroup.create({ data: { userId, enrollmentId: enrollment.id, totalSessions, isPrimary: !primary, ...labels } });
    }
  }

  // Everything already assigned to the class (homework, books, vocabulary lists) reaches the new member too.
  await syncAssignmentsForMember(classroom.id, userId);

  await notify(userId, { type: "LEVEL", title: `You joined ${classroom.name}`, body: `Your teacher added you to this ${level.name} class.`, href: "/attendance" });
  await audit(actor.id, "classroom.member.add", "Classroom", classroom.id, { userId });
}

export async function addExistingMemberAction(classroomId: string, email: string) {
  return runAction(async () => {
    const actor = await requireTeacherAction();
    const classroom = await manageable(actor, classroomId);
    const e = z.string().trim().toLowerCase().email("Enter a valid email").parse(email);
    const learner = await db.user.findUnique({ where: { email: e } });
    if (!learner) throw new ActionError("No account uses this email. Create a new account instead.");
    if (learner.role !== "USER") throw new ActionError("Only learner accounts can be added to a class.");
    if (!learner.isActive) throw new ActionError("This account is deactivated.");
    await addMember(actor, classroom, learner.id);
    revalidateClasses(classroom.id);
  }, "Learner added to the class.");
}

/** Create a learner account with a temporary password and add it to the class. Returns the password once. */
export async function createMemberAccountAction(classroomId: string, input: { fullName: string; email: string }) {
  return runAction(async () => {
    const actor = await requireTeacherAction();
    const classroom = await manageable(actor, classroomId);
    const data = newAccountSchema.parse({ ...input, className: classroom.name });
    const { user, tempPassword } = await createAccount(data, "USER", actor.id);
    await addMember(actor, classroom, user.id);
    await audit(actor.id, "user.create", "User", user.id, { email: user.email, role: "USER", classroom: classroom.id });
    revalidateClasses(classroom.id);
    return { email: user.email, tempPassword };
  }, "Account created and added to the class.");
}

/** Remove a learner from the class. Their level access and all learning data are kept. */
export async function removeMemberAction(classroomId: string, userId: string) {
  return runAction(async () => {
    const actor = await requireTeacherAction();
    const classroom = await manageable(actor, classroomId);
    const res = await db.classroomMember.deleteMany({ where: { classroomId: classroom.id, userId } });
    if (!res.count) throw new ActionError("This learner is not in the class.");
    await db.classGroup.updateMany({ where: { classroomId: classroom.id, userId }, data: { classroomId: null } });
    await audit(actor.id, "classroom.member.remove", "Classroom", classroom.id, { userId });
    revalidateClasses(classroom.id);
  }, "Learner removed from the class. Their progress is kept.");
}

/** Teachers can reset passwords only for learner accounts in their own classes. */
export async function resetMemberPasswordAction(classroomId: string, userId: string) {
  return runAction(async () => {
    const actor = await requireTeacherAction();
    const classroom = await manageable(actor, classroomId);
    const member = await db.classroomMember.findUnique({ where: { classroomId_userId: { classroomId: classroom.id, userId } }, include: { user: true } });
    if (!member) throw new ActionError("This learner is not in the class.");
    if (member.user.role !== "USER") throw new ActionError("Only learner passwords can be reset here.");
    const tempPassword = await resetToTempPassword(userId);
    await audit(actor.id, "user.password.reset", "User", userId, { classroom: classroom.id });
    return { email: member.user.email, tempPassword };
  }, "Temporary password issued.");
}
