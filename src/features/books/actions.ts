"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { ActionError, runAction } from "@/lib/action";
import { requireEnrollmentAction, requireUserAction } from "@/lib/dal/context";
import { BOOK_STATUSES } from "@/lib/constants";
import { DATE_KEY_RE, dateKeyToInstant, todayKey } from "@/lib/dates";

const optText = (max: number) => z.string().trim().max(max).optional().nullable().transform((v) => (v ? v : null));

const bookSchema = z
  .object({
    title: z.string().trim().min(1, "Title is required").max(200),
    author: optText(120),
    coverUrl: optText(500).refine((v) => !v || v.startsWith("/uploads/") || /^https?:\/\//.test(v), "Cover must be an http(s) URL or an uploaded image"),
    description: optText(4000),
    status: z.enum(BOOK_STATUSES),
    currentPage: z.coerce.number().int().min(0).max(100000).default(0),
    totalPages: z.coerce.number().int().min(1).max(100000).optional().nullable(),
    slotNumber: z.coerce.number().int().min(1).max(500).optional().nullable(),
    completedDate: z.string().regex(DATE_KEY_RE).optional().nullable(),
  })
  .refine((b) => !b.totalPages || b.currentPage <= b.totalPages, { message: "Current page cannot exceed total pages", path: ["currentPage"] });

export type BookInput = z.input<typeof bookSchema>;

function revalidateBooks() {
  revalidatePath("/books");
  revalidatePath("/sheet");
  revalidatePath("/dashboard");
}

async function assertSlotAvailable(enrollmentId: string, templateVersionId: string, slot: number | null | undefined, bookId?: string) {
  if (!slot) return;
  const section = await db.templateSection.findFirst({ where: { versionId: templateVersionId, type: "BOOKS" } });
  if (!section) throw new ActionError("This level has no Books section.");
  if (slot > section.cellCount) throw new ActionError(`Choose a book cell between 1 and ${section.cellCount}.`);
  const taken = await db.book.findFirst({ where: { enrollmentId, slotNumber: slot, deletedAt: null, ...(bookId ? { id: { not: bookId } } : {}) } });
  if (taken) throw new ActionError(`Book cell ${slot} is already used by "${taken.title}".`);
}

function completionFields(data: z.infer<typeof bookSchema>, timezone: string, prev?: { completedAt: Date | null; startedAt: Date | null }) {
  const completed = data.status === "COMPLETED";
  return {
    completedAt: completed ? dateKeyToInstant(data.completedDate ?? todayKey(timezone), timezone) : null,
    startedAt: prev?.startedAt ?? (data.status === "READING" || completed ? new Date() : null),
    currentPage: completed && data.totalPages ? data.totalPages : data.currentPage,
  };
}

export async function createBookAction(input: BookInput) {
  return runAction(async () => {
    const { user, enrollment, timezone } = await requireEnrollmentAction();
    const data = bookSchema.parse(input);
    await assertSlotAvailable(enrollment.id, enrollment.templateVersionId, data.slotNumber);
    const { completedDate: _c, ...rest } = data;
    void _c;
    const book = await db.book.create({
      data: { ...rest, ...completionFields(data, timezone), userId: user.id, enrollmentId: enrollment.id },
    });
    revalidateBooks();
    return book.id;
  }, "Book added.");
}

export async function updateBookAction(id: string, input: BookInput) {
  return runAction(async () => {
    const { user, timezone } = await requireEnrollmentAction();
    const book = await db.book.findFirst({ where: { id, userId: user.id, deletedAt: null }, include: { enrollment: true } });
    if (!book) throw new ActionError("Book not found.");
    const data = bookSchema.parse(input);
    await assertSlotAvailable(book.enrollmentId, book.enrollment.templateVersionId, data.slotNumber, book.id);
    const { completedDate: _c, ...rest } = data;
    void _c;
    const fields = completionFields(data, timezone, book);
    // Keep the original completion date when re-saving a completed book without a new date.
    if (data.status === "COMPLETED" && book.completedAt && !data.completedDate) fields.completedAt = book.completedAt;
    // Title, author, pages and note of an assigned book come from the teacher.
    const own = book.assignmentId ? { slotNumber: rest.slotNumber, status: rest.status, currentPage: rest.currentPage, coverUrl: rest.coverUrl } : rest;
    await db.book.update({ where: { id: book.id }, data: { ...own, ...fields } });
    revalidateBooks();
  }, "Book saved.");
}

export async function deleteBookAction(id: string) {
  return runAction(async () => {
    const user = await requireUserAction();
    const book = await db.book.findFirst({ where: { id, userId: user.id, deletedAt: null } });
    if (!book) throw new ActionError("Book not found.");
    if (book.assignmentId) throw new ActionError("Your teacher assigned this book, so it stays in your library.");
    await db.book.update({ where: { id: book.id }, data: { deletedAt: new Date(), slotNumber: null } });
    revalidateBooks();
  }, "Book deleted.");
}

/** Put an existing library book into a sheet cell (or remove it with slot = null). */
export async function assignBookSlotAction(bookId: string, slot: number | null) {
  return runAction(async () => {
    const { user, enrollment } = await requireEnrollmentAction();
    const book = await db.book.findFirst({ where: { id: bookId, userId: user.id, enrollmentId: enrollment.id, deletedAt: null } });
    if (!book) throw new ActionError("Book not found in this level.");
    await assertSlotAvailable(enrollment.id, enrollment.templateVersionId, slot, book.id);
    await db.book.update({ where: { id: book.id }, data: { slotNumber: slot } });
    revalidateBooks();
  }, slot ? "Book placed on your sheet." : "Book removed from the sheet.");
}

/** Log reading progress (creates a reading session entry). */
export async function logReadingAction(input: { bookId: string; toPage: number; minutes?: number | null }) {
  return runAction(async () => {
    const { user, timezone } = await requireEnrollmentAction();
    const data = z
      .object({ bookId: z.string().uuid(), toPage: z.coerce.number().int().min(0).max(100000), minutes: z.coerce.number().int().min(0).max(1440).optional().nullable() })
      .parse(input);
    const book = await db.book.findFirst({ where: { id: data.bookId, userId: user.id, deletedAt: null } });
    if (!book) throw new ActionError("Book not found.");
    if (book.totalPages && data.toPage > book.totalPages) throw new ActionError(`This book has ${book.totalPages} pages.`);
    const finished = !!book.totalPages && data.toPage >= book.totalPages;
    await db.$transaction([
      db.readingSession.create({ data: { userId: user.id, bookId: book.id, localDate: todayKey(timezone), fromPage: book.currentPage, toPage: data.toPage, minutes: data.minutes ?? null } }),
      db.book.update({
        where: { id: book.id },
        data: {
          currentPage: data.toPage,
          status: finished ? "COMPLETED" : book.status === "WANT_TO_READ" || book.status === "PAUSED" ? "READING" : book.status,
          startedAt: book.startedAt ?? new Date(),
          completedAt: finished ? book.completedAt ?? new Date() : book.completedAt,
        },
      }),
    ]);
    revalidateBooks();
    return finished;
  }, "Reading progress saved.");
}

export async function addReadingNoteAction(input: { bookId: string; content: string; page?: number | null }) {
  return runAction(async () => {
    const user = await requireUserAction();
    const data = z.object({ bookId: z.string().uuid(), content: z.string().trim().min(1).max(4000), page: z.coerce.number().int().min(0).optional().nullable() }).parse(input);
    const book = await db.book.findFirst({ where: { id: data.bookId, userId: user.id, deletedAt: null } });
    if (!book) throw new ActionError("Book not found.");
    await db.readingNote.create({ data: { userId: user.id, bookId: book.id, content: data.content, page: data.page ?? null } });
    revalidatePath("/books");
  }, "Note added.");
}

export async function deleteReadingNoteAction(id: string) {
  return runAction(async () => {
    const user = await requireUserAction();
    await db.readingNote.deleteMany({ where: { id, userId: user.id } });
    revalidatePath("/books");
  }, "Note deleted.");
}
