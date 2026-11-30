import "server-only";
import { db } from "@/lib/db";
import type { LearningContext } from "@/lib/dal/context";
import { parseTracks } from "@/lib/tracks";

/** Only allow http(s) URLs and same-origin paths to be rendered as links. */
export function safeHref(value: string | null | undefined): string | null {
  if (!value) return null;
  if (/^https?:\/\//i.test(value) || (value.startsWith("/") && !value.startsWith("//"))) return value;
  return null;
}

/** The playable audio tracks of a material (only safe links). */
export function tracksOf(m: { tracks: string }) {
  return parseTracks(m.tracks)
    .map((t) => ({ href: safeHref(t.url), name: t.name }))
    .filter((t): t is { href: string; name: string } => !!t.href);
}

/** The transcript of a material, or null when it has none. */
export function scriptOf(m: { scriptPath: string | null; scriptText: string | null }) {
  const href = safeHref(m.scriptPath);
  const text = m.scriptText?.trim() || null;
  return href || text ? { href, text } : null;
}

/**
 * Published materials a learner can see: materials teachers shared with a class they belong to,
 * plus older level-wide materials (no class) for their enrolled levels and global ones.
 */
export async function loadUserMaterials(ctx: LearningContext) {
  const levelIds = ctx.enrollments.map((e) => e.levelId);
  const memberships = await db.classroomMember.findMany({ where: { userId: ctx.user.id }, select: { classroomId: true } });
  const classroomIds = memberships.map((m) => m.classroomId);
  const rows = await db.learningMaterial.findMany({
    where: {
      deletedAt: null,
      isPublished: true,
      OR: [{ classroomId: { in: classroomIds } }, { classroomId: null, OR: [{ levelId: { in: levelIds } }, { levelId: null }] }],
    },
    include: { level: { select: { id: true, code: true, name: true, displayOrder: true } }, classroom: { select: { name: true } } },
    orderBy: [{ createdAt: "desc" }],
  });
  const currentLevelId = ctx.enrollment?.levelId ?? null;
  const materials = rows
    .map((m) => ({
      id: m.id,
      title: m.title,
      description: m.description,
      type: m.type,
      skill: m.skill,
      href: safeHref(m.url) ?? safeHref(m.filePath),
      isFile: !m.url && !!m.filePath,
      script: scriptOf(m),
      tracks: tracksOf(m),
      levelId: m.levelId,
      levelName: m.level?.name ?? null,
      levelCode: m.level?.code ?? null,
      className: m.classroom?.name ?? null,
      createdAt: m.createdAt.toISOString(),
    }))
    // Current level first, then other levels, then global.
    .sort((a, b) => rank(a.levelId) - rank(b.levelId));
  function rank(levelId: string | null) {
    if (levelId && levelId === currentLevelId) return 0;
    return levelId ? 1 : 2;
  }
  const levels = ctx.enrollments.map((e) => ({ id: e.levelId, name: e.level.name, code: e.level.code }));
  return { materials, levels, currentLevelId };
}

export type UserMaterialsData = Awaited<ReturnType<typeof loadUserMaterials>>;
