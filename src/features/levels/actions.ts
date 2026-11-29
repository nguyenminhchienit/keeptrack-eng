"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { ActionError, runAction } from "@/lib/action";
import { requireUserAction } from "@/lib/dal/context";
import { notify } from "@/features/notifications/service";
import { computeLevelProgress } from "@/features/tracking/progress";
import { parseJson } from "@/lib/utils";

/** Switch the active level. Never touches progress of any level. */
export async function switchLevelAction(enrollmentId: string) {
  return runAction(async () => {
    const user = await requireUserAction();
    const enrollment = await db.userLevelEnrollment.findFirst({
      where: { id: enrollmentId, userId: user.id, status: { not: "REVOKED" } },
      include: { level: true },
    });
    if (!enrollment) throw new ActionError("You are not enrolled in this level.");
    await db.profile.update({ where: { userId: user.id }, data: { currentEnrollmentId: enrollment.id } });
    revalidatePath("/", "layout");
    return enrollment.level.name;
  });
}

/** Self-enrollment for levels the administrator has opened, respecting prerequisites. */
export async function selfEnrollAction(levelId: string) {
  return runAction(async () => {
    const user = await requireUserAction();
    const level = await db.englishLevel.findFirst({ where: { id: levelId, deletedAt: null } });
    if (!level || level.status !== "ACTIVE") throw new ActionError("This level is not available.");
    if (!level.openEnrollment) throw new ActionError("Ask an administrator to grant you access to this level.");
    if (!level.publishedVersionId) throw new ActionError("This level has no published tracking sheet yet.");
    if (level.prerequisiteLevelId) {
      const prereq = await db.userLevelEnrollment.findUnique({
        where: { userId_levelId: { userId: user.id, levelId: level.prerequisiteLevelId } },
        include: { level: true },
      });
      if (!prereq || prereq.status !== "COMPLETED") {
        const p = await db.englishLevel.findUnique({ where: { id: level.prerequisiteLevelId } });
        throw new ActionError(`Complete ${p?.name ?? "the prerequisite level"} first.`);
      }
    }
    const existing = await db.userLevelEnrollment.findUnique({ where: { userId_levelId: { userId: user.id, levelId } } });
    if (existing?.status === "REVOKED") throw new ActionError("Your access to this level was removed by an administrator. Contact them to restore it.");
    if (existing) throw new ActionError("You are already enrolled in this level.");
    const enrollment = await db.userLevelEnrollment.create({ data: { userId: user.id, levelId, templateVersionId: level.publishedVersionId } });
    await db.profile.update({ where: { userId: user.id }, data: { currentEnrollmentId: enrollment.id } });
    await notify(user.id, { type: "LEVEL", title: `Enrolled in ${level.name}`, body: "Your new Keep-Track Sheet is ready.", href: "/sheet" });
    revalidatePath("/", "layout");
  }, "Enrolled successfully.");
}

/** Mark the current level completed when its completion requirements are met. */
export async function completeLevelAction(enrollmentId: string) {
  return runAction(async () => {
    const user = await requireUserAction();
    const enrollment = await db.userLevelEnrollment.findFirst({
      where: { id: enrollmentId, userId: user.id, status: "ACTIVE" },
      include: { level: true },
    });
    if (!enrollment) throw new ActionError("Level enrollment not found.");
    const progress = await computeLevelProgress(user.id, enrollment.id);
    const req = parseJson<{ minOverallPercent?: number; sections?: Record<string, number> }>(enrollment.level.completionRequirements, {});
    const minOverall = req.minOverallPercent ?? 100;
    if (progress.overallPercent < minOverall) {
      throw new ActionError(`Reach ${minOverall}% overall progress to complete this level (currently ${progress.overallPercent}%).`);
    }
    for (const [key, min] of Object.entries(req.sections ?? {})) {
      const s = progress.sections.find((x) => x.key === key);
      if (s && s.percent < min) throw new ActionError(`${s.title} needs ${min}% (currently ${s.percent}%).`);
    }
    await db.userLevelEnrollment.update({ where: { id: enrollment.id }, data: { status: "COMPLETED", completedAt: new Date() } });
    await notify(user.id, {
      type: "LEVEL",
      title: `🎓 ${enrollment.level.name} completed!`,
      body: "Congratulations! Your progress is saved. Check My English Levels for what's next.",
      href: "/levels",
    });
    revalidatePath("/", "layout");
  }, "Level completed. Congratulations!");
}
