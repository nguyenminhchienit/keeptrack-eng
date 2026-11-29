"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { ActionError, runAction } from "@/lib/action";
import { requireEnrollmentAction, requireUserAction } from "@/lib/dal/context";
import { DATE_KEY_RE, dateKeyToInstant, todayKey } from "@/lib/dates";
import { ATTENDANCE_STATUSES, TASK_STATUSES } from "@/lib/constants";
import { parseJson } from "@/lib/utils";
import { SPACED_REPETITION_DEFAULT_INTERVALS } from "@/lib/templates/cells";

const dateKey = z.string().regex(DATE_KEY_RE, "Invalid date");
const optText = (max: number) => z.string().trim().max(max).optional().nullable().transform((v) => (v ? v : null));

function revalidateTracking() {
  revalidatePath("/sheet");
  revalidatePath("/dashboard");
  revalidatePath("/calendar");
  revalidatePath("/analytics");
}

/**
 * Every completed self-study hour cell is backed by a 60-minute StudySession, so study time on the
 * dashboard, calendar, analytics and class views comes straight from the Keep-Track Sheet.
 */
async function syncHourSession(userId: string, enrollmentId: string, itemId: string, number: number, dateKey: string | null) {
  const comp = await db.trackingCompletion.findUnique({ where: { enrollmentId_itemId: { enrollmentId, itemId } } });
  if (!comp) return;
  if (comp.status !== "COMPLETED" || !comp.completedAt || !dateKey) {
    if (comp.studySessionId) {
      await db.trackingCompletion.update({ where: { id: comp.id }, data: { studySessionId: null } });
      await db.studySession.deleteMany({ where: { id: comp.studySessionId, userId } });
    }
    return;
  }
  const startedAt = comp.completedAt;
  const data = {
    title: `Self-study hour ${number}`,
    skill: "OTHER",
    startedAt,
    endedAt: new Date(startedAt.getTime() + 60 * 60_000),
    durationMinutes: 60,
    localDate: dateKey,
    notes: comp.notes,
    source: "SHEET",
  };
  if (comp.studySessionId) {
    const res = await db.studySession.updateMany({ where: { id: comp.studySessionId, userId }, data });
    if (res.count) return;
  }
  const s = await db.studySession.create({ data: { userId, enrollmentId, ...data } });
  await db.trackingCompletion.update({ where: { id: comp.id }, data: { studySessionId: s.id } });
}

/** Load an item and verify it belongs to the template version of the user's current enrollment. */
async function ownedItem(itemId: string, templateVersionId: string) {
  const item = await db.trackingItem.findFirst({
    where: { id: itemId, section: { versionId: templateVersionId } },
    include: { section: true },
  });
  if (!item) throw new ActionError("Tracking cell not found.");
  return item;
}

// ── One-tap toggle used by the Keep-Track Sheet ─────────────
// A sheet cell is either highlighted (done) or not. Turning a cell on records today's date; turning it
// off removes the record (or, for real books and units, just marks them not finished).

const toggleSchema = z.object({ itemId: z.string().uuid(), on: z.boolean() });

export async function toggleSheetCellAction(input: z.input<typeof toggleSchema>) {
  return runAction(async () => {
    const { user, enrollment, timezone } = await requireEnrollmentAction();
    const data = toggleSchema.parse(input);
    const item = await ownedItem(data.itemId, enrollment.templateVersionId);
    const today = todayKey(timezone);
    const now = dateKeyToInstant(today, timezone);
    const n = item.position;

    switch (item.section.type) {
      case "ATTENDANCE": {
        const group = await db.classGroup.findFirst({ where: { enrollmentId: enrollment.id, userId: user.id, isPrimary: true } });
        if (!group) throw new ActionError("Reload your sheet to set up attendance.");
        if (n > group.totalSessions) throw new ActionError(`This class has ${group.totalSessions} sessions.`);
        if (data.on) {
          await db.attendanceRecord.upsert({
            where: { classGroupId_sessionNumber: { classGroupId: group.id, sessionNumber: n } },
            create: { userId: user.id, enrollmentId: enrollment.id, classGroupId: group.id, sessionNumber: n, status: "PRESENT", date: today },
            update: { status: "PRESENT" },
          });
        } else {
          await db.attendanceRecord.deleteMany({ where: { classGroupId: group.id, sessionNumber: n } });
        }
        revalidatePath("/attendance");
        break;
      }
      case "UNITS": {
        const course = await db.course.findFirst({ where: { enrollmentId: enrollment.id, userId: user.id, trackingSectionKey: item.section.key, deletedAt: null } });
        if (!course) throw new ActionError("Reload your sheet to set up homework units.");
        const status = data.on ? "COMPLETED" : "TODO";
        await db.courseUnit.upsert({
          where: { courseId_number: { courseId: course.id, number: n } },
          create: { courseId: course.id, number: n, title: `Unit ${n}`, status, completedAt: data.on ? now : null },
          update: { status, completedAt: data.on ? now : null },
        });
        revalidatePath("/homework");
        break;
      }
      case "BOOKS": {
        const book = await db.book.findFirst({ where: { enrollmentId: enrollment.id, userId: user.id, deletedAt: null, slotNumber: n } });
        if (data.on) {
          if (book) {
            await db.book.update({ where: { id: book.id }, data: { status: "COMPLETED", completedAt: now, currentPage: book.totalPages ?? book.currentPage } });
          } else {
            await db.book.create({ data: { userId: user.id, enrollmentId: enrollment.id, slotNumber: n, title: `Book ${n}`, status: "COMPLETED", completedAt: now } });
          }
        } else if (book) {
          // Placeholder books made by a tap are removed; real books stay in the library as "reading".
          const placeholder = book.title === `Book ${n}` && !book.author && !book.totalPages;
          await db.book.update({
            where: { id: book.id },
            data: placeholder ? { deletedAt: new Date(), slotNumber: null } : { status: "READING", completedAt: null },
          });
        }
        revalidatePath("/books");
        break;
      }
      default: {
        // HOURS, SPACED_REPETITION, CHECKLIST
        const where = { enrollmentId_itemId: { enrollmentId: enrollment.id, itemId: item.id } };
        if (data.on) {
          await db.trackingCompletion.upsert({
            where,
            create: { userId: user.id, enrollmentId: enrollment.id, itemId: item.id, status: "COMPLETED", completedAt: now },
            update: { status: "COMPLETED", completedAt: now, dueAt: null },
          });
          if (item.section.type === "HOURS") await syncHourSession(user.id, enrollment.id, item.id, item.number, today);
        } else {
          const comp = await db.trackingCompletion.findUnique({ where });
          if (comp) {
            if (comp.title) await db.trackingCompletion.update({ where: { id: comp.id }, data: { status: "PENDING", completedAt: null, dueAt: null, studySessionId: null } });
            else await db.trackingCompletion.delete({ where: { id: comp.id } });
            if (comp.studySessionId) await db.studySession.deleteMany({ where: { id: comp.studySessionId, userId: user.id } });
          }
        }
        if (item.section.type === "SPACED_REPETITION") revalidatePath("/spaced-repetition");
      }
    }
    revalidateTracking();
  });
}

// ── Generic cells: HOURS, SPACED_REPETITION, CHECKLIST ─────────────────────

const genericCellSchema = z.object({
  itemId: z.string().uuid(),
  completed: z.boolean(),
  date: dateKey.optional().nullable(),
  dueDate: dateKey.optional().nullable(),
  title: optText(200),
  notes: optText(2000),
  vocabularyItemId: z.string().uuid().optional().nullable(),
  collectionId: z.string().uuid().optional().nullable(),
});

export async function saveTrackingCellAction(input: z.input<typeof genericCellSchema>) {
  return runAction(async () => {
    const { user, enrollment, timezone } = await requireEnrollmentAction();
    const data = genericCellSchema.parse(input);
    const item = await ownedItem(data.itemId, enrollment.templateVersionId);
    if (!["HOURS", "SPACED_REPETITION", "CHECKLIST"].includes(item.section.type)) throw new ActionError("Use the dedicated editor for this section.");

    if (data.vocabularyItemId) {
      const v = await db.vocabularyItem.findFirst({ where: { id: data.vocabularyItemId, userId: user.id, deletedAt: null } });
      if (!v) throw new ActionError("Vocabulary item not found.");
    }
    if (data.collectionId) {
      const c = await db.vocabularyCollection.findFirst({ where: { id: data.collectionId, userId: user.id } });
      if (!c) throw new ActionError("Collection not found.");
    }

    const completedKey = data.completed ? (data.date ?? todayKey(timezone)) : null;
    const completedAt = completedKey ? dateKeyToInstant(completedKey, timezone) : null;
    const payload = {
      status: data.completed ? "COMPLETED" : "PENDING",
      completedAt,
      dueAt: data.dueDate ? dateKeyToInstant(data.dueDate, timezone) : null,
      title: data.title,
      notes: data.notes,
      vocabularyItemId: data.vocabularyItemId ?? null,
      collectionId: data.collectionId ?? null,
    };
    await db.trackingCompletion.upsert({
      where: { enrollmentId_itemId: { enrollmentId: enrollment.id, itemId: item.id } },
      create: { userId: user.id, enrollmentId: enrollment.id, itemId: item.id, ...payload },
      update: payload,
    });

    // Spaced repetition: completing x(k) schedules x(k+1) of the same column.
    if (item.section.type === "SPACED_REPETITION" && completedAt && item.row < item.section.rows) {
      const intervals = parseJson<{ intervals?: number[] }>(item.section.config, {}).intervals ?? SPACED_REPETITION_DEFAULT_INTERVALS;
      const next = await db.trackingItem.findFirst({ where: { sectionId: item.sectionId, row: item.row + 1, number: item.number } });
      if (next) {
        const existing = await db.trackingCompletion.findUnique({ where: { enrollmentId_itemId: { enrollmentId: enrollment.id, itemId: next.id } } });
        if (existing?.status !== "COMPLETED") {
          const dueAt = new Date(completedAt.getTime() + (intervals[item.row] ?? 7) * 86_400_000);
          await db.trackingCompletion.upsert({
            where: { enrollmentId_itemId: { enrollmentId: enrollment.id, itemId: next.id } },
            create: { userId: user.id, enrollmentId: enrollment.id, itemId: next.id, status: "PENDING", dueAt, title: data.title, collectionId: data.collectionId ?? null, vocabularyItemId: data.vocabularyItemId ?? null },
            update: { dueAt, title: existing?.title ?? data.title, collectionId: existing?.collectionId ?? data.collectionId ?? null },
          });
        }
      }
    }
    if (item.section.type === "HOURS") await syncHourSession(user.id, enrollment.id, item.id, item.number, completedKey);
    revalidateTracking();
  }, input.completed ? "Cell completed." : "Cell saved.");
}

export async function clearTrackingCellAction(itemId: string) {
  return runAction(async () => {
    const { enrollment } = await requireEnrollmentAction();
    const item = await ownedItem(itemId, enrollment.templateVersionId);
    const comp = await db.trackingCompletion.findUnique({ where: { enrollmentId_itemId: { enrollmentId: enrollment.id, itemId: item.id } } });
    await db.trackingCompletion.deleteMany({ where: { enrollmentId: enrollment.id, itemId: item.id } });
    if (comp?.studySessionId) await db.studySession.deleteMany({ where: { id: comp.studySessionId, userId: comp.userId } });
    revalidateTracking();
  }, "Cell cleared.");
}

/** Assign learning content to a spaced-repetition column (all three review cells) and schedule x1. */
const srColumnSchema = z.object({
  sectionId: z.string().uuid(),
  number: z.number().int().min(1),
  title: z.string().trim().min(1, "Describe what you learned").max(200),
  collectionId: z.string().uuid().optional().nullable(),
  learnedDate: dateKey,
});

export async function assignSpacedRepetitionColumnAction(input: z.input<typeof srColumnSchema>) {
  return runAction(async () => {
    const { user, enrollment, timezone } = await requireEnrollmentAction();
    const data = srColumnSchema.parse(input);
    const section = await db.templateSection.findFirst({ where: { id: data.sectionId, versionId: enrollment.templateVersionId, type: "SPACED_REPETITION" } });
    if (!section) throw new ActionError("Section not found.");
    if (data.collectionId && !(await db.vocabularyCollection.findFirst({ where: { id: data.collectionId, userId: user.id } }))) {
      throw new ActionError("Collection not found.");
    }
    const intervals = parseJson<{ intervals?: number[] }>(section.config, {}).intervals ?? SPACED_REPETITION_DEFAULT_INTERVALS;
    const items = await db.trackingItem.findMany({ where: { sectionId: section.id, number: data.number }, orderBy: { row: "asc" } });
    const learned = dateKeyToInstant(data.learnedDate, timezone);
    for (const it of items) {
      const existing = await db.trackingCompletion.findUnique({ where: { enrollmentId_itemId: { enrollmentId: enrollment.id, itemId: it.id } } });
      const dueAt = it.row === 1 ? new Date(learned.getTime() + (intervals[0] ?? 1) * 86_400_000) : existing?.dueAt ?? null;
      await db.trackingCompletion.upsert({
        where: { enrollmentId_itemId: { enrollmentId: enrollment.id, itemId: it.id } },
        create: { userId: user.id, enrollmentId: enrollment.id, itemId: it.id, status: "PENDING", title: data.title, collectionId: data.collectionId ?? null, dueAt },
        update: { title: data.title, collectionId: data.collectionId ?? null, ...(existing?.status === "COMPLETED" ? {} : { dueAt }) },
      });
    }
    revalidateTracking();
    revalidatePath("/spaced-repetition");
  }, "Column scheduled.");
}

// ── Attendance cells ────────────────────────────────────────

const attendanceSchema = z.object({
  classGroupId: z.string().uuid().optional(),
  sessionNumber: z.number().int().min(1).max(500),
  status: z.enum(ATTENDANCE_STATUSES),
  date: dateKey,
  notes: optText(1000),
});

export async function saveAttendanceAction(input: z.input<typeof attendanceSchema>) {
  return runAction(async () => {
    const { user, enrollment } = await requireEnrollmentAction();
    const data = attendanceSchema.parse(input);
    const group = await db.classGroup.findFirst({
      where: data.classGroupId ? { id: data.classGroupId, userId: user.id, enrollmentId: enrollment.id } : { enrollmentId: enrollment.id, userId: user.id, isPrimary: true },
    });
    if (!group) throw new ActionError("Class not found.");
    if (data.sessionNumber > group.totalSessions) throw new ActionError(`This class has ${group.totalSessions} sessions.`);
    await db.attendanceRecord.upsert({
      where: { classGroupId_sessionNumber: { classGroupId: group.id, sessionNumber: data.sessionNumber } },
      create: { userId: user.id, enrollmentId: enrollment.id, classGroupId: group.id, sessionNumber: data.sessionNumber, status: data.status, date: data.date, notes: data.notes },
      update: { status: data.status, date: data.date, notes: data.notes },
    });
    revalidateTracking();
    revalidatePath("/attendance");
  }, "Attendance saved.");
}

export async function clearAttendanceAction(input: { classGroupId?: string; sessionNumber: number }) {
  return runAction(async () => {
    const { user, enrollment } = await requireEnrollmentAction();
    const group = await db.classGroup.findFirst({
      where: input.classGroupId ? { id: input.classGroupId, userId: user.id, enrollmentId: enrollment.id } : { enrollmentId: enrollment.id, userId: user.id, isPrimary: true },
    });
    if (!group) throw new ActionError("Class not found.");
    await db.attendanceRecord.deleteMany({ where: { classGroupId: group.id, sessionNumber: input.sessionNumber } });
    revalidateTracking();
    revalidatePath("/attendance");
  }, "Attendance cleared.");
}

// ── Unit cells ──────────────────────────────────────────────

const unitSchema = z.object({
  unitId: z.string().uuid(),
  title: z.string().trim().min(1).max(200),
  description: optText(2000),
  status: z.enum(TASK_STATUSES),
  completedDate: dateKey.optional().nullable(),
  notes: optText(2000),
});

export async function saveUnitAction(input: z.input<typeof unitSchema>) {
  return runAction(async () => {
    const { user, timezone } = await requireEnrollmentAction();
    const data = unitSchema.parse(input);
    const unit = await db.courseUnit.findFirst({ where: { id: data.unitId, course: { userId: user.id, deletedAt: null } } });
    if (!unit) throw new ActionError("Unit not found.");
    const completedAt = data.status === "COMPLETED" ? dateKeyToInstant(data.completedDate ?? todayKey(timezone), timezone) : null;
    await db.courseUnit.update({
      where: { id: unit.id },
      data: { title: data.title, description: data.description, status: data.status, completedAt, notes: data.notes },
    });
    revalidateTracking();
    revalidatePath("/homework");
  }, "Unit saved.");
}

// ── Motivations ─────────────────────────────────────────────

export async function addMotivationAction(text: string) {
  return runAction(async () => {
    const user = await requireUserAction();
    const value = z.string().trim().min(2, "Write a reason").max(300).parse(text);
    const max = await db.userMotivation.aggregate({ where: { userId: user.id }, _max: { displayOrder: true } });
    await db.userMotivation.create({ data: { userId: user.id, text: value, displayOrder: (max._max.displayOrder ?? -1) + 1 } });
    revalidatePath("/sheet");
    revalidatePath("/dashboard");
  }, "Reason added.");
}

export async function updateMotivationAction(id: string, text: string) {
  return runAction(async () => {
    const user = await requireUserAction();
    const value = z.string().trim().min(2, "Write a reason").max(300).parse(text);
    const res = await db.userMotivation.updateMany({ where: { id, userId: user.id }, data: { text: value } });
    if (!res.count) throw new ActionError("Reason not found.");
    revalidatePath("/sheet");
    revalidatePath("/dashboard");
  }, "Reason updated.");
}

export async function deleteMotivationAction(id: string) {
  return runAction(async () => {
    const user = await requireUserAction();
    await db.userMotivation.deleteMany({ where: { id, userId: user.id } });
    revalidatePath("/sheet");
    revalidatePath("/dashboard");
  }, "Reason removed.");
}

export async function reorderMotivationsAction(ids: string[]) {
  return runAction(async () => {
    const user = await requireUserAction();
    const parsed = z.array(z.string().uuid()).max(100).parse(ids);
    await db.$transaction(parsed.map((id, i) => db.userMotivation.updateMany({ where: { id, userId: user.id }, data: { displayOrder: i } })));
    revalidatePath("/sheet");
    revalidatePath("/dashboard");
  });
}

// ── Sheet profile header ────────────────────────────────────

export async function updateSheetProfileAction(input: { fullName: string; className?: string | null }) {
  return runAction(async () => {
    const user = await requireUserAction();
    const data = z.object({ fullName: z.string().trim().min(2).max(80), className: optText(80) }).parse(input);
    await db.profile.update({ where: { userId: user.id }, data });
    revalidatePath("/", "layout");
  }, "Profile updated.");
}
