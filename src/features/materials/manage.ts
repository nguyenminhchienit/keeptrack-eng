import "server-only";
import { db } from "@/lib/db";
import type { SessionUser } from "@/lib/auth/session";
import type { MaterialType, Skill } from "@/lib/constants";
import { parseTracks } from "@/lib/tracks";
import type { ClassOption, MaterialRow } from "@/components/materials/materials-manager";

/** Materials a staff member manages: a teacher's own classes, or everything for administrators. */
export async function loadManagedMaterials(user: SessionUser): Promise<{ rows: MaterialRow[]; classes: ClassOption[] }> {
  const admin = user.role === "ADMIN";
  const [materials, classrooms] = await Promise.all([
    db.learningMaterial.findMany({
      where: { deletedAt: null, ...(admin ? {} : { OR: [{ createdById: user.id }, { classroom: { teacherId: user.id } }] }) },
      orderBy: { createdAt: "desc" },
      include: {
        level: { select: { code: true } },
        classroom: { select: { name: true } },
        createdBy: { select: { email: true, profile: { select: { fullName: true } } } },
        _count: { select: { tasks: true } },
      },
    }),
    db.classroom.findMany({
      where: admin ? {} : { teacherId: user.id },
      orderBy: { name: "asc" },
      select: { id: true, name: true, level: { select: { code: true } } },
    }),
  ]);
  return {
    rows: materials.map((m) => ({
      id: m.id,
      title: m.title,
      description: m.description,
      type: m.type as MaterialType,
      url: m.url,
      filePath: m.filePath,
      scriptPath: m.scriptPath,
      scriptText: m.scriptText,
      tracks: parseTracks(m.tracks),
      skill: (m.skill as Skill | null) ?? null,
      classroomId: m.classroomId,
      className: m.classroom?.name ?? null,
      levelCode: m.level?.code ?? null,
      author: m.createdBy ? m.createdBy.profile?.fullName ?? m.createdBy.email : null,
      isPublished: m.isPublished,
      tasks: m._count.tasks,
    })),
    classes: classrooms.map((c) => ({ id: c.id, name: c.name, levelCode: c.level.code })),
  };
}
