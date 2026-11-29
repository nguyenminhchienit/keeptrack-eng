"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { ActionError, runAction } from "@/lib/action";
import { requireEnrollmentAction } from "@/lib/dal/context";

// Classes are created and managed by teachers/admins (see src/features/classrooms).
// Learners can only record attendance and choose which of their classes is shown on the sheet.

function revalidateAttendance() {
  revalidatePath("/attendance");
  revalidatePath("/sheet");
  revalidatePath("/dashboard");
  revalidatePath("/calendar");
}

async function sheetAttendanceCells(templateVersionId: string) {
  const s = await db.templateSection.findFirst({ where: { versionId: templateVersionId, type: "ATTENDANCE" } });
  return s?.cellCount ?? null;
}

async function ownClass(userId: string, enrollmentId: string, id: string) {
  const c = await db.classGroup.findFirst({ where: { id, userId, enrollmentId } });
  if (!c) throw new ActionError("Class not found.");
  return c;
}

async function assertFitsRecords(classGroupId: string, totalSessions: number) {
  const max = await db.attendanceRecord.aggregate({ where: { classGroupId }, _max: { sessionNumber: true } });
  if ((max._max.sessionNumber ?? 0) > totalSessions) {
    throw new ActionError(`Session ${max._max.sessionNumber} already has a record. Clear it first or keep at least that many sessions.`);
  }
}

/** Show this class on the Keep-Track Sheet. Its session count is aligned with the sheet's cells. */
export async function setPrimaryClassAction(id: string) {
  return runAction(async () => {
    const { user, enrollment } = await requireEnrollmentAction();
    const c = await ownClass(user.id, enrollment.id, id);
    const cells = (await sheetAttendanceCells(enrollment.templateVersionId)) ?? c.totalSessions;
    await assertFitsRecords(c.id, cells);
    await db.$transaction([
      db.classGroup.updateMany({ where: { enrollmentId: enrollment.id, userId: user.id }, data: { isPrimary: false } }),
      db.classGroup.update({ where: { id: c.id }, data: { isPrimary: true, totalSessions: cells } }),
    ]);
    revalidateAttendance();
  }, "This class is now shown on your Keep-Track Sheet.");
}
