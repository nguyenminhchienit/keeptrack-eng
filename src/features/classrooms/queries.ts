import "server-only";
import { notFound } from "next/navigation";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import type { SessionUser } from "@/lib/auth/session";
import { computeLevelProgressMany, ATTENDED_STATUSES } from "@/features/tracking/progress";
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
// Batched: a fixed number of queries per class, however many members it has.
async function memberRows(classroom: ClassroomWithMembers, since: string) {
  const userIds = classroom.members.map((m) => m.userId);
  if (!userIds.length) return [];
  const inClass = { userId: { in: userIds }, assignment: { classroomId: classroom.id } };
  const enrollments = await db.userLevelEnrollment.findMany({ where: { userId: { in: userIds }, levelId: classroom.levelId } });
  const enrollmentOf = new Map(enrollments.map((e) => [e.userId, e]));
  const enrollmentIds = enrollments.map((e) => e.id);
  const [progressMap, minutesRows, groups, homework, books] = await Promise.all([
    computeLevelProgressMany(enrollments.map((e) => ({ userId: e.userId, enrollmentId: e.id }))),
    enrollmentIds.length
      ? db.studySession.groupBy({ by: ["enrollmentId"], where: { enrollmentId: { in: enrollmentIds }, localDate: { gte: since } }, _sum: { durationMinutes: true } })
      : [],
    db.classGroup.findMany({ where: { userId: { in: userIds }, classroomId: classroom.id }, include: { records: { select: { status: true } } } }),
    db.homeworkTask.groupBy({ by: ["userId", "status"], where: inClass, _count: { _all: true } }),
    db.book.groupBy({ by: ["userId", "status"], where: { ...inClass, deletedAt: null }, _count: { _all: true } }),
  ]);
  const minutesOf = new Map(minutesRows.map((r) => [r.enrollmentId, r._sum.durationMinutes ?? 0]));
  const groupOf = new Map<string, (typeof groups)[number]>();
  for (const g of groups) if (!groupOf.has(g.userId)) groupOf.set(g.userId, g);
  const tally = (rows: { userId: string; status: string; _count: { _all: number } }[], userId: string) => {
    const mine = rows.filter((r) => r.userId === userId);
    return { total: mine.reduce((a, r) => a + r._count._all, 0), done: mine.filter((r) => r.status === "COMPLETED").reduce((a, r) => a + r._count._all, 0) };
  };

  return classroom.members.map((m) => {
    const enrollment = enrollmentOf.get(m.userId) ?? null;
    const progress = enrollment ? (progressMap.get(enrollment.id) ?? null) : null;
    const group = groupOf.get(m.userId) ?? null;
    const hw = tally(homework, m.userId);
    const bk = tally(books, m.userId);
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
      minutes30: enrollment ? (minutesOf.get(enrollment.id) ?? 0) : 0,
      attended,
      recorded: group?.records.length ?? 0,
      totalSessions: group?.totalSessions ?? 0,
      // Homework and books the teacher assigned to this class.
      assignedTotal: hw.total + bk.total,
      assignedDone: hw.done + bk.done,
    };
  });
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
