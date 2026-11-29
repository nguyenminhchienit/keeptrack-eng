import "server-only";
import { db } from "@/lib/db";
import { localDateKey } from "@/lib/dates";
import type { EnrollmentWithTemplate } from "@/lib/dal/context";

export async function loadBooks(userId: string, enrollment: EnrollmentWithTemplate, timezone: string) {
  const section = enrollment.templateVersion.sections.find((s) => s.type === "BOOKS") ?? null;
  const books = await db.book.findMany({
    where: { userId, enrollmentId: enrollment.id, deletedAt: null },
    orderBy: [{ updatedAt: "desc" }],
    include: {
      readingSessions: { orderBy: { createdAt: "desc" }, take: 50 },
      notes: { orderBy: { createdAt: "desc" } },
      assignment: { select: { dueDate: true, classroom: { select: { name: true, teacher: { select: { email: true, profile: { select: { fullName: true } } } } } } } },
    },
  });
  return {
    slotCount: section?.cellCount ?? 0,
    slotTitle: section?.title ?? "Books",
    books: books.map((b) => ({
      id: b.id,
      title: b.title,
      author: b.author,
      coverUrl: b.coverUrl,
      description: b.description,
      status: b.status,
      currentPage: b.currentPage,
      totalPages: b.totalPages,
      slotNumber: b.slotNumber,
      startedDate: b.startedAt ? localDateKey(b.startedAt, timezone) : null,
      completedDate: b.completedAt ? localDateKey(b.completedAt, timezone) : null,
      updatedAt: b.updatedAt.toISOString(),
      assigned: b.assignment
        ? {
            className: b.assignment.classroom.name,
            teacher: b.assignment.classroom.teacher.profile?.fullName ?? b.assignment.classroom.teacher.email,
            dueDate: b.assignment.dueDate,
          }
        : null,
      readingSessions: b.readingSessions.map((r) => ({ id: r.id, localDate: r.localDate, fromPage: r.fromPage, toPage: r.toPage, minutes: r.minutes })),
      notes: b.notes.map((n) => ({ id: n.id, page: n.page, content: n.content, createdAt: n.createdAt.toISOString() })),
    })),
  };
}

export type BooksData = Awaited<ReturnType<typeof loadBooks>>;
export type BookRow = BooksData["books"][number];
