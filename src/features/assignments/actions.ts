"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { ActionError, runAction } from "@/lib/action";
import { audit, requireTeacherAction } from "@/lib/dal/context";
import type { SessionUser } from "@/lib/auth/session";
import { notify } from "@/features/notifications/service";
import { PRIORITIES } from "@/lib/constants";
import { ASSIGNMENT_KINDS, fanOutAssignment, mergeWordDetails, parseWordList, parseWords, pushAssignmentUpdate, retractAssignment } from "./service";

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;
const optText = (max: number) => z.string().trim().max(max).optional().nullable().transform((v) => (v ? v : null));

const assignmentSchema = z
  .object({
    kind: z.enum(ASSIGNMENT_KINDS),
    classroomId: z.string().uuid("Choose a class"),
    title: z.string().trim().min(1, "Enter a title").max(200),
    description: optText(4000),
    dueDate: z.string().regex(DATE_KEY_RE, "Invalid date").optional().nullable().or(z.literal("")).transform((v) => (v ? v : null)),
    priority: z.enum(PRIORITIES).default("MEDIUM"),
    materialId: z.string().uuid().optional().nullable().or(z.literal("")).transform((v) => (v ? v : null)),
    author: optText(200),
    totalPages: z.coerce.number().int().min(1).max(20000).optional().nullable().or(z.literal("")).transform((v) => (v ? Number(v) : null)),
    wordsText: z.string().max(40000).optional().nullable(),
    // Structured words (from the AI generator) instead of the one-per-line text.
    wordsData: z
      .array(
        z.object({
          word: z.string().trim().min(1).max(120),
          meaning: z.string().trim().max(500).nullable().optional(),
          example: z.string().trim().max(1000).nullable().optional(),
          pronunciation: z.string().trim().max(120).nullable().optional(),
          partOfSpeech: z.string().trim().max(40).nullable().optional(),
          definition: z.string().trim().max(1000).nullable().optional(),
        }),
      )
      .max(300)
      .optional()
      .nullable(),
  })
  .transform((v, ctx) => {
    const words =
      v.kind !== "VOCABULARY"
        ? []
        : v.wordsData?.length
          ? v.wordsData.map((w) => ({
              word: w.word,
              meaning: w.meaning || null,
              example: w.example || null,
              pronunciation: w.pronunciation || null,
              partOfSpeech: w.partOfSpeech || null,
              definition: w.definition || null,
            }))
          : parseWordList(v.wordsText ?? "");
    if (v.kind === "VOCABULARY" && words.length === 0) ctx.addIssue({ code: "custom", message: "Add at least one word (one per line)." });
    if (words.length > 300) ctx.addIssue({ code: "custom", message: "A list can have up to 300 words." });
    return {
      kind: v.kind,
      classroomId: v.classroomId,
      title: v.title,
      description: v.description,
      dueDate: v.dueDate,
      priority: v.kind === "HOMEWORK" ? v.priority : "MEDIUM",
      materialId: v.kind === "HOMEWORK" ? v.materialId : null,
      author: v.kind === "BOOK" ? v.author : null,
      totalPages: v.kind === "BOOK" ? v.totalPages : null,
      words: v.kind === "VOCABULARY" ? JSON.stringify(words) : null,
    };
  });
export type AssignmentInput = z.input<typeof assignmentSchema>;

const KIND_PATH = { HOMEWORK: "/homework", BOOK: "/books", VOCABULARY: "/vocabulary" } as const;
const KIND_LABEL = { HOMEWORK: "homework", BOOK: "book to read", VOCABULARY: "vocabulary list" } as const;

async function manageableClassroom(user: SessionUser, classroomId: string) {
  const c = await db.classroom.findUnique({ where: { id: classroomId }, include: { teacher: { include: { profile: true } } } });
  if (!c || (user.role !== "ADMIN" && c.teacherId !== user.id)) throw new ActionError("Class not found.");
  return c;
}

async function manageableAssignment(user: SessionUser, id: string) {
  const a = await db.classAssignment.findUnique({ where: { id }, include: { classroom: true } });
  if (!a || (user.role !== "ADMIN" && a.classroom.teacherId !== user.id)) throw new ActionError("Assignment not found.");
  return a;
}

async function checkMaterial(classroomId: string, materialId: string | null) {
  if (!materialId) return;
  const m = await db.learningMaterial.findFirst({ where: { id: materialId, deletedAt: null, classroomId } });
  if (!m) throw new ActionError("Attach a material shared with this class.");
}

function revalidateAll(classroomId: string) {
  for (const p of ["/teaching/assignments", "/teaching/progress", "/classes", `/classes/${classroomId}`, "/homework", "/books", "/vocabulary", "/dashboard"]) revalidatePath(p);
}

export async function createAssignmentAction(input: AssignmentInput) {
  return runAction(async () => {
    const user = await requireTeacherAction();
    const data = assignmentSchema.parse(input);
    const classroom = await manageableClassroom(user, data.classroomId);
    await checkMaterial(classroom.id, data.materialId);
    const a = await db.classAssignment.create({ data: { ...data, createdById: user.id } });
    const learners = await fanOutAssignment(a);
    const teacher = classroom.teacher.profile?.fullName ?? "Your teacher";
    await Promise.all(
      learners.map((userId) =>
        notify(userId, {
          type: a.kind === "HOMEWORK" ? "HOMEWORK" : "SYSTEM",
          title: `New ${KIND_LABEL[a.kind as keyof typeof KIND_LABEL]}: ${a.title}`,
          body: `${teacher} assigned this to ${classroom.name}${a.dueDate ? ` · due ${a.dueDate}` : ""}.`,
          href: KIND_PATH[a.kind as keyof typeof KIND_PATH],
          dedupeKey: `assignment:${a.id}`,
        }),
      ),
    );
    await audit(user.id, "assignment.create", "ClassAssignment", a.id, { classroomId: classroom.id, kind: a.kind });
    revalidateAll(classroom.id);
    return { id: a.id, learners: learners.length };
  }, "Assigned to the class.");
}

export async function updateAssignmentAction(id: string, input: AssignmentInput) {
  return runAction(async () => {
    const user = await requireTeacherAction();
    const existing = await manageableAssignment(user, id);
    const data = assignmentSchema.parse({ ...input, kind: existing.kind, classroomId: existing.classroomId });
    if (data.words) data.words = JSON.stringify(mergeWordDetails(parseWords(data.words), parseWords(existing.words)));
    await checkMaterial(existing.classroomId, data.materialId);
    const a = await db.classAssignment.update({ where: { id }, data: { ...data, kind: existing.kind, classroomId: existing.classroomId } });
    await pushAssignmentUpdate(a);
    await audit(user.id, "assignment.update", "ClassAssignment", a.id);
    revalidateAll(a.classroomId);
  }, "Assignment updated for every learner.");
}

export async function deleteAssignmentAction(id: string) {
  return runAction(async () => {
    const user = await requireTeacherAction();
    const a = await manageableAssignment(user, id);
    await retractAssignment(a);
    await db.classAssignment.delete({ where: { id } });
    await audit(user.id, "assignment.delete", "ClassAssignment", id, { classroomId: a.classroomId, kind: a.kind });
    revalidateAll(a.classroomId);
  }, "Assignment removed.");
}
