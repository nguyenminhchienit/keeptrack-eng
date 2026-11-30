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
