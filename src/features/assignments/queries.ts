import "server-only";
import { db } from "@/lib/db";
import type { SessionUser } from "@/lib/auth/session";
import { MASTERED_INTERVAL } from "@/features/vocabulary/sm2";
import { parseWords } from "./service";

export type LearnerState = "todo" | "doing" | "done";

/** Everything a teacher assigned (all classes for admins), with each learner's state on their copy. */
export async function loadAssignments(user: SessionUser) {
  const classes = await db.classroom.findMany({
    where: user.role === "ADMIN" ? {} : { teacherId: user.id },
    orderBy: { createdAt: "desc" },
    select: { id: true, name: true, level: { select: { code: true } }, _count: { select: { members: true } } },
  });
  const classIds = classes.map((c) => c.id);
  const [assignments, materials] = await Promise.all([
    db.classAssignment.findMany({
      where: { classroomId: { in: classIds } },
      orderBy: { createdAt: "desc" },
      include: {
        classroom: { select: { name: true } },
        material: { select: { id: true, title: true } },
        tasks: { select: { status: true, user: { select: { id: true, email: true, profile: { select: { fullName: true } } } } } },
        books: {
          where: { deletedAt: null },
          select: { status: true, currentPage: true, totalPages: true, user: { select: { id: true, email: true, profile: { select: { fullName: true } } } } },
        },
        collections: {
          select: {
            user: { select: { id: true, email: true, profile: { select: { fullName: true } } } },
            items: { select: { vocabulary: { select: { intervalDays: true, lastReviewedAt: true } } } },
          },
        },
      },
    }),
    db.learningMaterial.findMany({
      where: { classroomId: { in: classIds }, deletedAt: null },
      orderBy: { title: "asc" },
      select: { id: true, title: true, classroomId: true },
    }),
  ]);

  const name = (u: { email: string; profile: { fullName: string } | null }) => u.profile?.fullName ?? u.email;

  const rows = assignments.map((a) => {
    let learners: { userId: string; name: string; state: LearnerState; detail: string }[] = [];
    if (a.kind === "HOMEWORK") {
      learners = a.tasks.map((t) => ({
        userId: t.user.id,
        name: name(t.user),
        state: t.status === "COMPLETED" ? "done" : t.status === "IN_PROGRESS" ? "doing" : "todo",
        detail: t.status === "COMPLETED" ? "Completed" : t.status === "IN_PROGRESS" ? "In progress" : "To do",
      }));
    } else if (a.kind === "BOOK") {
      learners = a.books.map((b) => ({
        userId: b.user.id,
        name: name(b.user),
        state: b.status === "COMPLETED" ? "done" : b.status === "READING" || b.currentPage > 0 ? "doing" : "todo",
        detail:
          b.status === "COMPLETED" ? "Finished" : b.currentPage > 0 ? `Page ${b.currentPage}${b.totalPages ? ` / ${b.totalPages}` : ""}` : b.status === "PAUSED" ? "Paused" : "Not started",
      }));
    } else {
      learners = a.collections.map((c) => {
        const total = c.items.length;
        const reviewed = c.items.filter((i) => i.vocabulary.lastReviewedAt).length;
        const mastered = c.items.filter((i) => i.vocabulary.intervalDays >= MASTERED_INTERVAL).length;
        return {
          userId: c.user.id,
          name: name(c.user),
          state: total && mastered === total ? "done" : reviewed > 0 ? "doing" : "todo",
          detail: `${reviewed}/${total} reviewed · ${mastered} mastered`,
        };
      });
    }
    learners.sort((x, y) => x.name.localeCompare(y.name));
    return {
      id: a.id,
      kind: a.kind as "HOMEWORK" | "BOOK" | "VOCABULARY",
      classroomId: a.classroomId,
      className: a.classroom.name,
      title: a.title,
      description: a.description,
      dueDate: a.dueDate,
      priority: a.priority,
      materialId: a.materialId,
      materialTitle: a.material?.title ?? null,
      author: a.author,
      totalPages: a.totalPages,
      words: parseWords(a.words),
      createdAt: a.createdAt.toISOString(),
      learners,
      done: learners.filter((l) => l.state === "done").length,
      doing: learners.filter((l) => l.state === "doing").length,
    };
  });

  return {
    classes: classes.map((c) => ({ id: c.id, name: c.name, levelCode: c.level.code, members: c._count.members })),
    materials,
    assignments: rows,
  };
}

export type AssignmentsData = Awaited<ReturnType<typeof loadAssignments>>;
export type AssignmentRow = AssignmentsData["assignments"][number];

/** What the learner's teachers assigned, newest first, for the dashboard card. */
export async function loadLearnerAssignments(userId: string, enrollmentId: string) {
  const [tasks, books, collections] = await Promise.all([
    db.homeworkTask.findMany({
      where: { userId, enrollmentId, assignmentId: { not: null } },
      orderBy: { createdAt: "desc" },
      take: 10,
      select: { id: true, title: true, status: true, dueDate: true, createdAt: true, assignment: { select: { classroom: { select: { name: true } } } } },
    }),
    db.book.findMany({
      where: { userId, enrollmentId, assignmentId: { not: null }, deletedAt: null },
      orderBy: { createdAt: "desc" },
      take: 10,
      select: { id: true, title: true, status: true, createdAt: true, assignment: { select: { dueDate: true, classroom: { select: { name: true } } } } },
    }),
    db.vocabularyCollection.findMany({
      where: { userId, assignmentId: { not: null } },
      orderBy: { createdAt: "desc" },
      take: 10,
      select: {
        id: true,
        name: true,
        createdAt: true,
        assignment: { select: { dueDate: true, classroom: { select: { name: true } } } },
        items: { select: { vocabulary: { select: { lastReviewedAt: true } } } },
      },
    }),
  ]);
  const items = [
    ...tasks.map((t) => ({
      id: `task-${t.id}`,
      kind: "HOMEWORK" as const,
      title: t.title,
      className: t.assignment?.classroom.name ?? "",
      dueDate: t.dueDate,
      done: t.status === "COMPLETED",
      detail: t.status === "COMPLETED" ? "Completed" : t.status === "IN_PROGRESS" ? "In progress" : "To do",
      href: "/homework",
      createdAt: t.createdAt.toISOString(),
    })),
    ...books.map((b) => ({
      id: `book-${b.id}`,
      kind: "BOOK" as const,
      title: b.title,
      className: b.assignment?.classroom.name ?? "",
      dueDate: b.assignment?.dueDate ?? null,
      done: b.status === "COMPLETED",
      detail: b.status === "COMPLETED" ? "Finished" : b.status === "READING" ? "Reading" : "Not started",
      href: "/books",
      createdAt: b.createdAt.toISOString(),
    })),
    ...collections.map((c) => {
      const reviewed = c.items.filter((i) => i.vocabulary.lastReviewedAt).length;
      return {
        id: `vocab-${c.id}`,
        kind: "VOCABULARY" as const,
        title: c.name,
        className: c.assignment?.classroom.name ?? "",
        dueDate: c.assignment?.dueDate ?? null,
        done: c.items.length > 0 && reviewed === c.items.length,
        detail: `${reviewed}/${c.items.length} words reviewed`,
        href: "/vocabulary",
        createdAt: c.createdAt.toISOString(),
      };
    }),
  ];
  // Open work first (soonest due), then finished.
  items.sort((a, b) => Number(a.done) - Number(b.done) || (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999") || b.createdAt.localeCompare(a.createdAt));
  return items;
}
export type LearnerAssignment = Awaited<ReturnType<typeof loadLearnerAssignments>>[number];
