"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { ActionError, runAction } from "@/lib/action";
import { audit, requireTeacherAction } from "@/lib/dal/context";
import type { SessionUser } from "@/lib/auth/session";
import { MATERIAL_TYPES, SKILLS } from "@/lib/constants";
import { isUploadedFileUrl } from "@/lib/upload-kinds";
import { MAX_TRACKS } from "@/lib/tracks";

// Teachers upload learning materials for their own classes; administrators moderate (hide / delete).

const materialSchema = z
  .object({
    title: z.string().trim().min(1, "Title is required").max(200),
    description: z.string().trim().max(2000).optional().nullable(),
    type: z.enum(MATERIAL_TYPES),
    url: z
      .string()
      .trim()
      .max(1000)
      .optional()
      .nullable()
      .refine((v) => !v || /^https?:\/\//.test(v), "URL must start with http:// or https://"),
    filePath: z
      .string()
      .trim()
      .max(500)
      .optional()
      .nullable()
      .refine((v) => !v || isUploadedFileUrl(v), "Invalid file"),
    // Transcript for audio: an uploaded file and/or pasted text.
    scriptPath: z
      .string()
      .trim()
      .max(500)
      .optional()
      .nullable()
      .refine((v) => !v || isUploadedFileUrl(v), "Invalid script file"),
    scriptText: z.string().trim().max(50000, "The script is too long (max 50,000 characters)").optional().nullable(),
    // Several audio files sharing one script (audio materials only).
    tracks: z
      .array(z.object({ url: z.string().trim().max(500).refine(isUploadedFileUrl, "Invalid audio file"), name: z.string().trim().min(1).max(120) }))
      .max(MAX_TRACKS, `Up to ${MAX_TRACKS} audio files`)
      .optional(),
    skill: z.enum(SKILLS).optional().nullable().or(z.literal("")),
    classroomId: z.string().uuid("Choose a class"),
    isPublished: z.boolean(),
  })
  .refine((m) => m.url || m.filePath || (m.type === "AUDIO" && m.tracks?.length), { message: "Provide a link or upload a file", path: ["url"] });

export type MaterialInput = z.input<typeof materialSchema>;

function revalidateMaterials() {
  revalidatePath("/teaching/materials");
  revalidatePath("/admin/materials");
  revalidatePath("/materials");
}

/** A class the user may publish materials to: their own class (teachers) or any class (admins). */
async function manageableClassroom(user: SessionUser, classroomId: string) {
  const c = await db.classroom.findFirst({ where: { id: classroomId, ...(user.role === "ADMIN" ? {} : { teacherId: user.id }) } });
  if (!c) throw new ActionError("Class not found.");
  return c;
}

/** Admins manage every material; teachers only materials they uploaded or that belong to their classes. */
async function manageableMaterial(user: SessionUser, id: string) {
  const m = await db.learningMaterial.findFirst({ where: { id, deletedAt: null }, include: { classroom: { select: { teacherId: true } } } });
  if (!m) throw new ActionError("Material not found.");
  if (user.role !== "ADMIN" && m.createdById !== user.id && m.classroom?.teacherId !== user.id) throw new ActionError("You can only manage your own materials.");
  return m;
}

function toData(m: z.infer<typeof materialSchema>, levelId: string) {
  // Audio with uploaded files: the track list is the source of truth and filePath mirrors the first track.
  const tracks = m.type === "AUDIO" ? (m.tracks ?? []) : [];
  return {
    title: m.title,
    description: m.description || null,
    type: m.type,
    url: m.url || null,
    filePath: tracks[0]?.url ?? (m.filePath || null),
    tracks: JSON.stringify(tracks),
    scriptPath: m.scriptPath || null,
    scriptText: m.scriptText || null,
    skill: m.skill || null,
    classroomId: m.classroomId,
    levelId,
    isPublished: m.isPublished,
  };
}

export async function createMaterialAction(input: MaterialInput) {
  return runAction(async () => {
    const user = await requireTeacherAction();
    const data = materialSchema.parse(input);
    const classroom = await manageableClassroom(user, data.classroomId);
    const m = await db.learningMaterial.create({ data: { ...toData(data, classroom.levelId), createdById: user.id } });
    await audit(user.id, "material.create", "LearningMaterial", m.id, { title: m.title, classroomId: classroom.id });
    revalidateMaterials();
  }, "Material added.");
}

export async function updateMaterialAction(id: string, input: MaterialInput) {
  return runAction(async () => {
    const user = await requireTeacherAction();
    await manageableMaterial(user, id);
    const data = materialSchema.parse(input);
    const classroom = await manageableClassroom(user, data.classroomId);
    await db.learningMaterial.update({ where: { id }, data: toData(data, classroom.levelId) });
    await audit(user.id, "material.update", "LearningMaterial", id, { title: data.title });
    revalidateMaterials();
  }, "Material saved.");
}

export async function setMaterialPublishedAction(id: string, isPublished: boolean) {
  return runAction(async () => {
    const user = await requireTeacherAction();
    await manageableMaterial(user, id);
    await db.learningMaterial.update({ where: { id }, data: { isPublished } });
    await audit(user.id, isPublished ? "material.publish" : "material.unpublish", "LearningMaterial", id);
    revalidateMaterials();
  }, isPublished ? "Material published." : "Material hidden.");
}

/** Soft delete: keeps homework tasks that reference the material intact. */
export async function deleteMaterialAction(id: string) {
  return runAction(async () => {
    const user = await requireTeacherAction();
    await manageableMaterial(user, id);
    await db.learningMaterial.update({ where: { id }, data: { deletedAt: new Date(), isPublished: false } });
    await audit(user.id, "material.delete", "LearningMaterial", id);
    revalidateMaterials();
  }, "Material deleted.");
}
