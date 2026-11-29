// E2E helper: create a ready-to-use account directly in the database (self-registration is disabled).
// Usage: tsx scripts/e2e-user.ts <email> <password> [USER|TEACHER|ADMIN] [full name]
//        tsx scripts/e2e-user.ts --cleanup   (removes every *@example.test account)
import { createPrismaClient } from "../src/lib/prisma-factory";
import bcrypt from "bcryptjs";

const db = createPrismaClient();

async function main() {
  if (process.argv[2] === "--cleanup") {
    const users = await db.user.findMany({ where: { email: { endsWith: "@example.test" }, isDemo: false, role: { in: ["USER", "TEACHER", "ADMIN"] } }, select: { id: true } });
    const ids = users.map((u) => u.id);
    await db.classroom.deleteMany({ where: { teacherId: { in: ids } } });
    const r = await db.user.deleteMany({ where: { id: { in: ids } } });
    console.log(`removed ${r.count} e2e account(s)`);
    return;
  }
  const [email, password, role = "USER", fullName = "E2E User"] = process.argv.slice(2);
  if (!email?.endsWith("@example.test") || !password) throw new Error("email must end with @example.test");
  await db.user.create({
    data: {
      email,
      passwordHash: await bcrypt.hash(password, 10),
      role,
      emailVerifiedAt: new Date(),
      profile: { create: { fullName, className: "A2 Test Class" } },
      settings: { create: {} },
      motivations: { create: [{ text: "I want to speak English fluently and confidently.", displayOrder: 0 }] },
    },
  });
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
