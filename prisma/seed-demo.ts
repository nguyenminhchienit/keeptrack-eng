// Demo data for development previews ONLY.
// Creates a demo learner and a demo teacher (both isDemo=true). Real users are never touched.
// Remove with: npm run db:seed:demo -- --remove
import { createPrismaClient } from "../src/lib/prisma-factory";
import bcrypt from "bcryptjs";
import { DEFAULT_MOTIVATIONS } from "../src/lib/constants";
import { seedDemoAssignments } from "./demo-assignments";

const prisma = createPrismaClient();
const DEMO_EMAIL = "demo@keeptrack.local";
const TEACHER_EMAIL = "teacher@keeptrack.local";
const TZ = "Asia/Ho_Chi_Minh";

function dayKey(daysAgo: number) {
  const d = new Date(Date.now() - daysAgo * 86_400_000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
}
function at(daysAgo: number, hour: number) {
  const d = new Date(`${dayKey(daysAgo)}T00:00:00+07:00`);
  return new Date(d.getTime() + hour * 3_600_000);
}
// Deterministic pseudo-random so demo data is stable between runs.
let seed = 42;
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

async function main() {
  const existing = await prisma.user.findUnique({ where: { email: DEMO_EMAIL } });
  if (existing && !existing.isDemo) throw new Error(`${DEMO_EMAIL} exists and is not a demo account — refusing to modify it.`);
  const existingTeacher = await prisma.user.findUnique({ where: { email: TEACHER_EMAIL } });
  if (existingTeacher && !existingTeacher.isDemo) throw new Error(`${TEACHER_EMAIL} exists and is not a demo account — refusing to modify it.`);
  if (existing) await prisma.user.delete({ where: { id: existing.id } });
  if (existingTeacher) {
    await prisma.classroom.deleteMany({ where: { teacherId: existingTeacher.id } });
    await prisma.user.delete({ where: { id: existingTeacher.id } });
  }
  if (process.argv.includes("--remove")) {
    console.log("Demo user removed.");
    return;
  }

  const level = await prisma.englishLevel.findUniqueOrThrow({ where: { code: "A2" } });
  if (!level.publishedVersionId) throw new Error("A2 has no published template. Run `npm run db:seed` first.");

  const user = await prisma.user.create({
    data: {
      email: DEMO_EMAIL,
      passwordHash: await bcrypt.hash("12345678", 12),
      isDemo: true,
      emailVerifiedAt: new Date(),
      profile: { create: { fullName: "Demo Learner", className: "A2 Evening Class (demo)" } },
      settings: { create: { timezone: TZ, dailyTargetMinutes: 60 } },
      motivations: { create: DEFAULT_MOTIVATIONS.map((text, i) => ({ text, displayOrder: i })) },
    },
  });
  const enrollment = await prisma.userLevelEnrollment.create({ data: { userId: user.id, levelId: level.id, templateVersionId: level.publishedVersionId } });
  await prisma.profile.update({ where: { userId: user.id }, data: { currentEnrollmentId: enrollment.id } });

  const sections = await prisma.templateSection.findMany({ where: { versionId: level.publishedVersionId }, include: { items: { orderBy: { position: "asc" } } } });
  const sec = (type: string) => sections.find((s) => s.type === type)!;

  // Self-study hours ticked on the sheet over the last 90 days (~70% of days, 1-2 hours a day).
  // Each completed hour cell is backed by a 60-minute StudySession, exactly like the app does.
  const hours = sec("HOURS");
  let cell = 0;
  for (let d = 89; d >= 0 && cell < hours.items.length; d--) {
    if (rand() < 0.3) continue;
    const count = rand() < 0.3 ? 2 : 1;
    for (let k = 0; k < count && cell < hours.items.length; k++) {
      const item = hours.items[cell]!;
      const completedAt = new Date(`${dayKey(d)}T00:00:00+07:00`);
      const start = at(d, 19 + k);
      const session = await prisma.studySession.create({
        data: {
          userId: user.id,
          enrollmentId: enrollment.id,
          title: `Self-study hour ${item.number}`,
          skill: "OTHER",
          startedAt: start,
          endedAt: new Date(start.getTime() + 60 * 60_000),
          durationMinutes: 60,
          localDate: dayKey(d),
          source: "SHEET",
        },
      });
      await prisma.trackingCompletion.create({ data: { userId: user.id, enrollmentId: enrollment.id, itemId: item.id, status: "COMPLETED", completedAt, studySessionId: session.id } });
      cell++;
    }
  }

  // Attendance: 20 of 36 sessions, twice a week
  // Demo teacher who owns the class the demo learner belongs to.
  const teacher = await prisma.user.create({
    data: {
      email: TEACHER_EMAIL,
      passwordHash: await bcrypt.hash("12345678", 12),
      role: "TEACHER",
      isDemo: true,
      emailVerifiedAt: new Date(),
      profile: { create: { fullName: "Ms. Lan (demo teacher)" } },
      settings: { create: { timezone: TZ } },
    },
  });
  const classroom = await prisma.classroom.create({
    data: { name: "A2 Evening Class (demo)", schedule: "Tue & Thu 19:00", levelId: level.id, teacherId: teacher.id, members: { create: { userId: user.id, addedById: teacher.id } } },
  });
  const group = await prisma.classGroup.create({
    data: { userId: user.id, enrollmentId: enrollment.id, classroomId: classroom.id, name: classroom.name, teacher: "Ms. Lan (demo teacher)", schedule: classroom.schedule, totalSessions: 36, isPrimary: true },
  });
  for (let n = 1; n <= 20; n++) {
    const r = rand();
    await prisma.attendanceRecord.create({
      data: { userId: user.id, enrollmentId: enrollment.id, classGroupId: group.id, sessionNumber: n, date: dayKey(84 - n * 4), status: r < 0.8 ? "PRESENT" : r < 0.9 ? "LATE" : r < 0.95 ? "EXCUSED" : "ABSENT" },
    });
  }

  // RESTA units: 1..80, first 27 completed, 28-29 in progress
  const course = await prisma.course.create({ data: { userId: user.id, enrollmentId: enrollment.id, title: sec("UNITS").title, trackingSectionKey: sec("UNITS").key } });
  await prisma.courseUnit.createMany({
    data: Array.from({ length: 80 }, (_, i) => ({
      courseId: course.id,
      number: i + 1,
      title: `Unit ${i + 1}`,
      status: i < 27 ? "COMPLETED" : i < 29 ? "IN_PROGRESS" : "TODO",
      completedAt: i < 27 ? at(85 - i * 3, 21) : null,
    })),
  });
  const unit28 = await prisma.courseUnit.findFirstOrThrow({ where: { courseId: course.id, number: 28 } });
  await prisma.homeworkTask.createMany({
    data: [
      { userId: user.id, enrollmentId: enrollment.id, unitId: unit28.id, title: "Workbook p. 42–43", priority: "HIGH", dueDate: dayKey(-1), status: "TODO" },
      { userId: user.id, enrollmentId: enrollment.id, unitId: unit28.id, title: "Listening exercise 28B", priority: "MEDIUM", dueDate: dayKey(-3), status: "IN_PROGRESS" },
      { userId: user.id, enrollmentId: enrollment.id, unitId: unit28.id, title: "Write 5 sentences with past simple", priority: "LOW", dueDate: dayKey(-5), status: "TODO" },
    ],
  });

  // Books
  const books = [
    { title: "The Little Prince", author: "Antoine de Saint-Exupéry", status: "COMPLETED", totalPages: 96, slot: 1 },
    { title: "Charlotte's Web", author: "E. B. White", status: "COMPLETED", totalPages: 184, slot: 2 },
    { title: "Holes", author: "Louis Sachar", status: "READING", totalPages: 233, currentPage: 120, slot: 3 },
    { title: "Wonder", author: "R. J. Palacio", status: "WANT_TO_READ", totalPages: 310, slot: null },
  ];
  for (const [i, b] of books.entries()) {
    await prisma.book.create({
      data: {
        userId: user.id,
        enrollmentId: enrollment.id,
        title: b.title,
        author: b.author,
        status: b.status,
        totalPages: b.totalPages,
        currentPage: b.status === "COMPLETED" ? b.totalPages : b.currentPage ?? 0,
        slotNumber: b.slot,
        startedAt: b.status !== "WANT_TO_READ" ? at(80 - i * 20, 20) : null,
        completedAt: b.status === "COMPLETED" ? at(60 - i * 20, 21) : null,
      },
    });
  }

  // Vocabulary
  const words: [string, string, string, string][] = [
    ["achieve", "/əˈtʃiːv/", "đạt được", "to succeed in doing something"],
    ["borrow", "/ˈbɒr.əʊ/", "mượn", "to take something with the intention of returning it"],
    ["confident", "/ˈkɒn.fɪ.dənt/", "tự tin", "feeling sure about your abilities"],
    ["decide", "/dɪˈsaɪd/", "quyết định", "to choose something after thinking"],
    ["journey", "/ˈdʒɜː.ni/", "chuyến đi", "the act of travelling from one place to another"],
    ["neighbour", "/ˈneɪ.bər/", "hàng xóm", "a person who lives near you"],
    ["improve", "/ɪmˈpruːv/", "cải thiện", "to make or become better"],
    ["habit", "/ˈhæb.ɪt/", "thói quen", "something you do often and regularly"],
  ];
  const collection = await prisma.vocabularyCollection.create({ data: { userId: user.id, name: "Unit 1–5 words (demo)" } });
  for (const [i, [word, pron, vi, def]] of words.entries()) {
    const v = await prisma.vocabularyItem.create({
      data: {
        userId: user.id,
        levelId: level.id,
        word,
        pronunciation: pron,
        vietnameseMeaning: vi,
        definition: def,
        partOfSpeech: i % 3 === 0 ? "verb" : i % 3 === 1 ? "noun" : "adjective",
        repetitions: i % 4,
        intervalDays: [0, 1, 6, 25][i % 4]!,
        nextReviewAt: i % 2 === 0 ? new Date(Date.now() - 3_600_000) : new Date(Date.now() + (i + 1) * 86_400_000),
        lastReviewedAt: i % 4 ? new Date(Date.now() - 2 * 86_400_000) : null,
      },
    });
    await prisma.vocabularyCollectionItem.create({ data: { collectionId: collection.id, vocabularyId: v.id } });
  }

  // Spaced repetition: columns 1-4 scheduled with mixed progress
  const sr = sec("SPACED_REPETITION");
  const item = (row: number, n: number) => sr.items.find((i) => i.row === row && i.number === n)!;
  for (let n = 1; n <= 4; n++) {
    const learned = 20 - n * 4;
    for (let row = 1; row <= 3; row++) {
      const done = row <= 4 - n;
      await prisma.trackingCompletion.create({
        data: {
          userId: user.id,
          enrollmentId: enrollment.id,
          itemId: item(row, n).id,
          title: `Unit ${n} vocabulary`,
          collectionId: collection.id,
          status: done ? "COMPLETED" : "PENDING",
          completedAt: done ? at(learned - [1, 3, 7][row - 1]!, 20) : null,
          dueAt: done ? null : at(learned - [1, 3, 7][row - 1]!, 9),
        },
      });
    }
  }


  await seedDemoAssignments(classroom.id, teacher.id);

  console.log(`Demo teacher ${TEACHER_EMAIL} / 12345678 — owns "${classroom.name}".`);
  console.log(`Demo user ${DEMO_EMAIL} / 12345678 — ${cell} self-study hour cells.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
