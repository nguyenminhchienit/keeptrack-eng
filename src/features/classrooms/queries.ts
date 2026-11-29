import "server-only";
import { notFound } from "next/navigation";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import type { SessionUser } from "@/lib/auth/session";
import { computeLevelProgress, ATTENDED_STATUSES } from "@/features/tracking/progress";
import { shiftDateKey, todayKey } from "@/lib/dates";
import { loadEnrollmentWithTemplate } from "@/lib/dal/context";
import { loadDashboard } from "@/features/dashboard/queries";
import { loadSheet } from "@/features/tracking/sheet";

export async function classroomFormOptions(user: SessionUser) {
  const [levels, teachers] = await Promise.all([
    db.englishLevel.findMany({ where: { status: "ACTIVE", deletedAt: null, publishedVersionId: { not: null } }, orderBy: { displayOrder: "asc" }, select: { id: true, code: true, name: true } }),
    user.role === "ADMIN"
      ? db.user.findMany({ where: { role: { in: ["TEACHER", "ADMIN"] }, isActive: true }, include: { profile: true }, orderBy: { email: "asc" } })
      : Promise.resolve([]),
  ]);
  return { levels, teachers: teachers.map((t) => ({ id: t.id, name: t.profile?.fullName ?? t.email, role: t.role })) };
}

type ClassroomWithMembers = Prisma.ClassroomGetPayload<{ include: { members: { include: { user: { include: { profile: true } } } } } }>;

/** Read-only progress of every member of a class, in the class level. */
async function memberRows(classroom: ClassroomWithMembers, since: string) {
  return Promise.all(
    classroom.members.map(async (m) => {
      const enrollment = await db.userLevelEnrollment.findUnique({ where: { userId_levelId: { userId: m.userId, levelId: classroom.levelId } } });
      const inClass = { userId: m.userId, assignment: { classroomId: classroom.id } };
      const [progress, minutes, group, hwTotal, hwDone, bookTotal, bookDone] = await Promise.all([
        enrollment ? computeLevelProgress(m.userId, enrollment.id) : null,
        enrollment
          ? db.studySession.aggregate({ where: { userId: m.userId, enrollmentId: enrollment.id, localDate: { gte: since } }, _sum: { durationMinutes: true } })
          : null,
        db.classGroup.findFirst({ where: { userId: m.userId, classroomId: classroom.id }, include: { records: { select: { status: true } } } }),
        db.homeworkTask.count({ where: inClass }),
        db.homeworkTask.count({ where: { ...inClass, status: "COMPLETED" } }),
        db.book.count({ where: { ...inClass, deletedAt: null } }),
        db.book.count({ where: { ...inClass, deletedAt: null, status: "COMPLETED" } }),
      ]);
      const attended = group?.records.filter((r) => ATTENDED_STATUSES.includes(r.status)).length ?? 0;
      return {
        userId: m.userId,
        name: m.user.profile?.fullName ?? m.user.email,
        email: m.user.email,
        avatarUrl: m.user.profile?.avatarUrl ?? null,
        isActive: m.user.isActive,
        mustChangePassword: m.user.mustChangePassword,
        lastActiveAt: m.user.lastActiveAt?.toISOString() ?? null,
        joinedAt: m.joinedAt.toISOString(),
        enrollmentStatus: enrollment?.status ?? null,
        overallPercent: progress?.overallPercent ?? 0,
        completedCells: progress?.completedCells ?? 0,
        totalCells: progress?.totalCells ?? 0,
        sections: progress?.sections.map((s) => ({ key: s.key, type: s.type, title: s.title, completed: s.completed, total: s.total, percent: s.percent })) ?? [],
        minutes30: minutes?._sum.durationMinutes ?? 0,
        attended,
        recorded: group?.records.length ?? 0,
        totalSessions: group?.totalSessions ?? 0,
        // Homework and books the teacher assigned to this class.
        assignedTotal: hwTotal + bookTotal,
        assignedDone: hwDone + bookDone,
      };
    }),
  );
}
export type MemberProgressRow = Awaited<ReturnType<typeof memberRows>>[number];

const sinceFor = (user: SessionUser) => shiftDateKey(todayKey(user.settings?.timezone ?? "UTC"), -29);

/** Class detail with each member's read-only progress in the class level. */
export async function loadClassroom(user: SessionUser, id: string) {
  const classroom = await db.classroom.findUnique({
    where: { id },
    include: {
      level: true,
      teacher: { include: { profile: true } },
      members: { include: { user: { include: { profile: true } } }, orderBy: { joinedAt: "asc" } },
    },
  });
  if (!classroom || (user.role !== "ADMIN" && classroom.teacherId !== user.id)) notFound();
  const members = await memberRows(classroom, sinceFor(user));
  return { classroom, members };
}

/** Every class the user teaches (all classes for admins) with each learner's progress. */
export async function loadTeachingProgress(user: SessionUser) {
  const classes = await db.classroom.findMany({
    where: user.role === "ADMIN" ? {} : { teacherId: user.id },
    include: {
      level: true,
      teacher: { include: { profile: true } },
      members: { include: { user: { include: { profile: true } } }, orderBy: { joinedAt: "asc" } },
    },
    orderBy: [{ createdAt: "desc" }],
  });
  const since = sinceFor(user);
  return Promise.all(
    classes.map(async (c) => {
      const members = await memberRows(c, since);
      return {
        id: c.id,
        name: c.name,
        schedule: c.schedule,
        levelCode: c.level.code,
        levelName: c.level.name,
        teacherName: c.teacher.profile?.fullName ?? c.teacher.email,
        averagePercent: members.length ? Math.round(members.reduce((a, m) => a + m.overallPercent, 0) / members.length) : 0,
        members,
      };
    }),
  );
}
export type TeachingClass = Awaited<ReturnType<typeof loadTeachingProgress>>[number];

/**
 * One member's full progress in the class level, read-only, for the class teacher (or an admin):
 * the same numbers and 267-cell sheet the learner sees on their own dashboard.
 */
export async function loadMemberProgress(user: SessionUser, classroomId: string, memberId: string) {
  const classroom = await db.classroom.findUnique({ where: { id: classroomId }, include: { level: true } });
  if (!classroom || (user.role !== "ADMIN" && classroom.teacherId !== user.id)) notFound();
  const membership = await db.classroomMember.findUnique({
    where: { classroomId_userId: { classroomId, userId: memberId } },
    include: { user: { include: { profile: true, settings: true } } },
  });
  if (!membership) notFound();
  const member = membership.user;
  const timezone = member.settings?.timezone ?? "Asia/Ho_Chi_Minh";
  const enrollment = await loadEnrollmentWithTemplate(member.id, classroom.levelId);
  if (!enrollment) return { classroom, member, enrollment: null, dashboard: null, sheet: null, timezone };
  const [dashboard, sheet] = await Promise.all([
    loadDashboard(member.id, enrollment, timezone, member.settings?.dailyTargetMinutes ?? 60),
    loadSheet(member.id, enrollment, timezone),
  ]);
  return { classroom, member, enrollment, dashboard, sheet, timezone };
}
