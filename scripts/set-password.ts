// Dev helper: set an account's password directly. Usage: tsx scripts/set-password.ts <email> <password>
import { createPrismaClient } from "../src/lib/prisma-factory";
import bcrypt from "bcryptjs";

const db = createPrismaClient();
async function main() {
  const [email, password] = process.argv.slice(2);
  if (!email || !password) throw new Error("Usage: tsx scripts/set-password.ts <email> <password>");
  const user = await db.user.update({
    where: { email: email.toLowerCase() },
    data: { passwordHash: await bcrypt.hash(password, 12) },
  });
  console.log(`password updated for ${user.email}`);
}
main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
