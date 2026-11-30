import "server-only";
import { db } from "@/lib/db";
import { localDateKey } from "@/lib/dates";
import { ensureSheetBacking } from "@/features/tracking/sheet";
import { safeHref, scriptOf, tracksOf } from "@/features/materials/queries";
import type { EnrollmentWithTemplate } from "@/lib/dal/context";

export async function loadHomework(userId: string, enrollment: EnrollmentWithTemplate, timezone: string) {
  await ensureSheetBacking(userId, enrollment);
  const [courses, tasks, materials] = await Promise.all([
    db.course.findMany({
      where: { userId, enrollmentId: enrollment.id, deletedAt: null },
      orderBy: [{ trackingSectionKey: "desc" }, { createdAt: "asc" }],
      include: {
        units: {
          orderBy: { number: "asc" },
          include: { lessons: { orderBy: { displayOrder: "asc" } } },
        },
      },
    }),
    db.homeworkTask.findMany({
      where: {
        userId,
        enrollmentId: enrollment.id,
        OR: [{ unitId: null }, { unit: { course: { deletedAt: null } } }],
      },
      orderBy: { createdAt: "desc" },
      include: {
        material: { select: { id: true, title: true, url: true, filePath: true, scriptPath: true, scriptText: true, tracks: true } },
        assignment: { select: { classroom: { select: { name: true, teacher: { select: { email: true, profile: { select: { fullName: true } } } } } } } },
      },
    }),
    db.learningMaterial.findMany({
      where: {
        deletedAt: null,
        isPublished: true,
        OR: [
          { classroom: { members: { some: { userId } } } },
          { classroomId: null, OR: [{ levelId: enrollment.levelId }, { levelId: null }] },
        ],
      },
      orderBy: { title: "asc" },
      select: { id: true, title: true },
    }),
  ]);

  return {
    courses: courses.map((c) => ({
      id: c.id,
      title: c.title,
      description: c.description,
      linked: !!c.trackingSectionKey,
      units: c.units.map((u) => ({
        id: u.id,
        number: u.number,
        title: u.title,
        description: u.description,
        status: u.status,
        notes: u.notes,
        completedDate: u.completedAt ? localDateKey(u.completedAt, timezone) : null,
        lessons: u.lessons.map((l) => ({ id: l.id, title: l.title, description: l.description, isCompleted: l.isCompleted })),
      })),
    })),
    tasks: tasks.map((t) => ({
      id: t.id,
      title: t.title,
      description: t.description,
      status: t.status,
      priority: t.priority,
      dueDate: t.dueDate,
      unitId: t.unitId,
      lessonId: t.lessonId,
      materialId: t.materialId,
      material: t.material
        ? { id: t.material.id, title: t.material.title, href: safeHref(t.material.url) ?? safeHref(t.material.filePath), script: scriptOf(t.material), tracks: tracksOf(t.material) }
        : null,
      createdAt: t.createdAt.toISOString(),
      completedAt: t.completedAt?.toISOString() ?? null,
      // Assigned by a teacher: the learner updates the status; the teacher owns the rest.
      assigned: t.assignment
        ? { className: t.assignment.classroom.name, teacher: t.assignment.classroom.teacher.profile?.fullName ?? t.assignment.classroom.teacher.email }
        : null,
    })),
    materials,
  };
}

export type HomeworkData = Awaited<ReturnType<typeof loadHomework>>;
export type HomeworkCourse = HomeworkData["courses"][number];
export type HomeworkUnit = HomeworkCourse["units"][number];
export type HomeworkTaskRow = HomeworkData["tasks"][number];
