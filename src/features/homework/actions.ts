"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { ActionError, runAction } from "@/lib/action";
import { requireEnrollmentAction } from "@/lib/dal/context";
import { PRIORITIES, TASK_STATUSES } from "@/lib/constants";
import { DATE_KEY_RE } from "@/lib/dates";

const optText = (max: number) => z.string().trim().max(max).optional().nullable().transform((v) => (v ? v : null));
const optId = z.string().uuid().optional().nullable().or(z.literal("")).transform((v) => (v ? v : null));

function revalidateHomework() {
  revalidatePath("/homework");
  revalidatePath("/sheet");
  revalidatePath("/dashboard");
}

async function ownCourse(userId: string, enrollmentId: string, courseId: string) {
  const course = await db.course.findFirst({ where: { id: courseId, userId, enrollmentId, deletedAt: null } });
  if (!course) throw new ActionError("Course not found.");
  return course;
}

async function ownUnit(userId: string, enrollmentId: string, unitId: string) {
  const unit = await db.courseUnit.findFirst({ where: { id: unitId, course: { userId, enrollmentId, deletedAt: null } }, include: { course: true } });
  if (!unit) throw new ActionError("Unit not found.");
  return unit;
}

async function ownLesson(userId: string, enrollmentId: string, lessonId: string) {
  const lesson = await db.lesson.findFirst({ where: { id: lessonId, unit: { course: { userId, enrollmentId, deletedAt: null } } } });
  if (!lesson) throw new ActionError("Lesson not found.");
  return lesson;
}

// ── Courses ────────────────────────────────────────────────

const courseSchema = z.object({ title: z.string().trim().min(1, "Title is required").max(200), description: optText(2000) });

export async function createCourseAction(input: z.input<typeof courseSchema>) {
  return runAction(async () => {
    const { user, enrollment } = await requireEnrollmentAction();
    const data = courseSchema.parse(input);
    const course = await db.course.create({ data: { ...data, userId: user.id, enrollmentId: enrollment.id } });
    revalidateHomework();
    return course.id;
  }, "Course created.");
}

export async function updateCourseAction(id: string, input: z.input<typeof courseSchema>) {
  return runAction(async () => {
    const { user, enrollment } = await requireEnrollmentAction();
    const course = await ownCourse(user.id, enrollment.id, id);
    const data = courseSchema.parse(input);
    await db.course.update({ where: { id: course.id }, data });
    revalidateHomework();
  }, "Course updated.");
}

export async function deleteCourseAction(id: string) {
  return runAction(async () => {
    const { user, enrollment } = await requireEnrollmentAction();
    const course = await ownCourse(user.id, enrollment.id, id);
    if (course.trackingSectionKey) throw new ActionError("This course is linked to your Keep-Track Sheet and cannot be deleted.");
    await db.course.update({ where: { id: course.id }, data: { deletedAt: new Date() } });
    // Tasks of a deleted course are hidden with it (they reference its units).
    revalidateHomework();
  }, "Course deleted.");
}

// ── Units ──────────────────────────────────────────────────

const unitSchema = z.object({ courseId: z.string().uuid(), title: z.string().trim().min(1, "Title is required").max(200), description: optText(2000) });

export async function createUnitAction(input: z.input<typeof unitSchema>) {
  return runAction(async () => {
    const { user, enrollment } = await requireEnrollmentAction();
    const data = unitSchema.parse(input);
    const course = await ownCourse(user.id, enrollment.id, data.courseId);
    const max = await db.courseUnit.aggregate({ where: { courseId: course.id }, _max: { number: true } });
    const unit = await db.courseUnit.create({ data: { courseId: course.id, number: (max._max.number ?? 0) + 1, title: data.title, description: data.description } });
    revalidateHomework();
    return unit.id;
  }, "Unit added.");
}

export async function deleteUnitAction(id: string) {
  return runAction(async () => {
    const { user, enrollment } = await requireEnrollmentAction();
    const unit = await ownUnit(user.id, enrollment.id, id);
    if (unit.course.trackingSectionKey) throw new ActionError("Units linked to your Keep-Track Sheet cannot be deleted. Edit them instead.");
    await db.courseUnit.delete({ where: { id: unit.id } });
    revalidateHomework();
  }, "Unit deleted.");
}

// Unit edits (title, description, status, completion date, notes) go through
// saveUnitAction in src/features/tracking/actions.ts so the sheet grid stays in sync.

// ── Lessons ────────────────────────────────────────────────

const lessonSchema = z.object({ title: z.string().trim().min(1, "Title is required").max(200), description: optText(2000) });

export async function createLessonAction(unitId: string, input: z.input<typeof lessonSchema>) {
  return runAction(async () => {
    const { user, enrollment } = await requireEnrollmentAction();
    const unit = await ownUnit(user.id, enrollment.id, unitId);
    const data = lessonSchema.parse(input);
    const max = await db.lesson.aggregate({ where: { unitId: unit.id }, _max: { displayOrder: true } });
    await db.lesson.create({ data: { ...data, unitId: unit.id, displayOrder: (max._max.displayOrder ?? -1) + 1 } });
    revalidateHomework();
  }, "Lesson added.");
}

export async function updateLessonAction(id: string, input: z.input<typeof lessonSchema>) {
  return runAction(async () => {
    const { user, enrollment } = await requireEnrollmentAction();
    const lesson = await ownLesson(user.id, enrollment.id, id);
    const data = lessonSchema.parse(input);
    await db.lesson.update({ where: { id: lesson.id }, data });
    revalidateHomework();
  }, "Lesson updated.");
}

export async function toggleLessonAction(id: string, isCompleted: boolean) {
  return runAction(async () => {
    const { user, enrollment } = await requireEnrollmentAction();
    const lesson = await ownLesson(user.id, enrollment.id, id);
    await db.lesson.update({ where: { id: lesson.id }, data: { isCompleted: Boolean(isCompleted) } });
    revalidateHomework();
  });
}

export async function deleteLessonAction(id: string) {
  return runAction(async () => {
    const { user, enrollment } = await requireEnrollmentAction();
    const lesson = await ownLesson(user.id, enrollment.id, id);
    await db.lesson.delete({ where: { id: lesson.id } });
    revalidateHomework();
  }, "Lesson deleted.");
}

// ── Tasks ──────────────────────────────────────────────────

const taskSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(200),
  description: optText(4000),
  status: z.enum(TASK_STATUSES),
  priority: z.enum(PRIORITIES),
  dueDate: z.string().regex(DATE_KEY_RE, "Invalid date").optional().nullable().or(z.literal("")).transform((v) => (v ? v : null)),
  unitId: optId,
  lessonId: optId,
  materialId: optId,
});

export type TaskInput = z.input<typeof taskSchema>;

async function validateTaskRefs(userId: string, enrollmentId: string, levelId: string, data: z.infer<typeof taskSchema>) {
  if (data.unitId) await ownUnit(userId, enrollmentId, data.unitId);
  if (data.lessonId) {
    const lesson = await ownLesson(userId, enrollmentId, data.lessonId);
    if (data.unitId && lesson.unitId !== data.unitId) throw new ActionError("The lesson does not belong to the selected unit.");
    if (!data.unitId) data.unitId = lesson.unitId;
  }
  if (data.materialId) {
    const m = await db.learningMaterial.findFirst({
      where: { id: data.materialId, deletedAt: null, isPublished: true, OR: [{ levelId }, { levelId: null }] },
    });
    if (!m) throw new ActionError("Learning material not found.");
  }
}

export async function createTaskAction(input: TaskInput) {
  return runAction(async () => {
    const { user, enrollment } = await requireEnrollmentAction();
    const data = taskSchema.parse(input);
    await validateTaskRefs(user.id, enrollment.id, enrollment.levelId, data);
    const task = await db.homeworkTask.create({
      data: { ...data, userId: user.id, enrollmentId: enrollment.id, completedAt: data.status === "COMPLETED" ? new Date() : null },
    });
    revalidateHomework();
    return task.id;
  }, "Task created.");
}

export async function updateTaskAction(id: string, input: TaskInput) {
  return runAction(async () => {
    const { user, enrollment } = await requireEnrollmentAction();
    const task = await db.homeworkTask.findFirst({ where: { id, userId: user.id, enrollmentId: enrollment.id } });
    if (!task) throw new ActionError("Task not found.");
    const data = taskSchema.parse(input);
    await validateTaskRefs(user.id, enrollment.id, enrollment.levelId, data);
    const completedAt = data.status === "COMPLETED" ? task.completedAt ?? new Date() : null;
    if (task.assignmentId) {
      // The teacher owns title, instructions, due date, priority and attachment of assigned homework.
      await db.homeworkTask.update({ where: { id: task.id }, data: { status: data.status, unitId: data.unitId, lessonId: data.lessonId, completedAt } });
    } else {
      await db.homeworkTask.update({ where: { id: task.id }, data: { ...data, completedAt } });
    }
    revalidateHomework();
  }, "Task saved.");
}

export async function setTaskStatusAction(id: string, status: string) {
  return runAction(async () => {
    const { user, enrollment } = await requireEnrollmentAction();
    const s = z.enum(TASK_STATUSES).parse(status);
    const task = await db.homeworkTask.findFirst({ where: { id, userId: user.id, enrollmentId: enrollment.id } });
    if (!task) throw new ActionError("Task not found.");
    await db.homeworkTask.update({ where: { id: task.id }, data: { status: s, completedAt: s === "COMPLETED" ? task.completedAt ?? new Date() : null } });
    revalidateHomework();
  });
}

export async function deleteTaskAction(id: string) {
  return runAction(async () => {
    const { user, enrollment } = await requireEnrollmentAction();
    const task = await db.homeworkTask.findFirst({ where: { id, userId: user.id, enrollmentId: enrollment.id } });
    if (!task) throw new ActionError("Task not found.");
    if (task.assignmentId) throw new ActionError("This homework was assigned by your teacher, so it can't be deleted. Mark it completed instead.");
    await db.homeworkTask.delete({ where: { id: task.id } });
    revalidateHomework();
  }, "Task deleted.");
}
