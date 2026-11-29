import { db } from "../src/lib/db";
import { fanOutAssignment } from "../src/features/assignments/service";

function dayKey(offset: number) {
  const d = new Date(Date.now() + offset * 86_400_000);
  return d.toISOString().slice(0, 10);
}

/** Homework, a book and a vocabulary list the demo teacher assigns to the demo class. Idempotent. */
export async function seedDemoAssignments(classroomId: string, teacherId: string) {
  if (await db.classAssignment.count({ where: { classroomId } })) return 0;
  const list = [
    {
      kind: "HOMEWORK",
      title: "Workbook p.24 — Past simple, exercises 1–4",
      description: "Write the answers in your notebook. Bring questions to Thursday's class.",
      dueDate: dayKey(3),
      priority: "HIGH",
    },
    {
      kind: "HOMEWORK",
      title: "Record a 1-minute voice message about your weekend",
      description: "Use at least five past-simple verbs. Send it in the class chat.",
      dueDate: dayKey(6),
      priority: "MEDIUM",
    },
    {
      kind: "BOOK",
      title: "The Last Sherlock Holmes Story",
      author: "Michael Dibdin (Oxford Bookworms, Stage 3)",
      totalPages: 80,
      description: "Read chapters 1–3 first. Note five new words per chapter.",
      dueDate: dayKey(21),
    },
    {
      kind: "VOCABULARY",
      title: "Unit 4 — Travel",
      description: "Study these before the speaking test.",
      dueDate: dayKey(10),
      words: JSON.stringify([
        { word: "luggage", meaning: "hành lý", example: "I lost my luggage at the airport." },
        { word: "boarding pass", meaning: "thẻ lên máy bay", example: "Have your boarding pass ready." },
        { word: "delay", meaning: "sự trì hoãn", example: "There is a two-hour delay." },
        { word: "destination", meaning: "điểm đến", example: "Our final destination is Da Nang." },
        { word: "reservation", meaning: "sự đặt chỗ", example: "I have a reservation for two nights." },
        { word: "sightseeing", meaning: "tham quan", example: "We went sightseeing in Hoi An." },
        { word: "souvenir", meaning: "quà lưu niệm", example: "She bought a souvenir for her mum." },
        { word: "check in", meaning: "làm thủ tục", example: "You can check in online." },
      ]),
    },
  ];
  for (const a of list) {
    const row = await db.classAssignment.create({ data: { classroomId, createdById: teacherId, ...a } });
    await fanOutAssignment(row);
  }
  return list.length;
}
