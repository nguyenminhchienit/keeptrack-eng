// Dev helper: mint a session cookie for a user (for local smoke tests only).
import { createPrismaClient } from "../src/lib/prisma-factory";
import { createHash, randomBytes } from "node:crypto";
const db = createPrismaClient();
(async () => {
  const email = process.argv[2] ?? "admin@keeptrack.local";
  const user = await db.user.findUniqueOrThrow({ where: { email } });
  const token = randomBytes(32).toString("base64url");
  await db.authSession.create({ data: { userId: user.id, tokenHash: createHash("sha256").update(token).digest("hex"), expiresAt: new Date(Date.now() + 86400000) } });
  process.stdout.write(token);
})().finally(() => db.$disconnect());
