import { PrismaClient, type Prisma } from "@prisma/client";
import { PrismaLibSQL } from "@prisma/adapter-libsql";

/**
 * Creates the Prisma client for the app, seeds and scripts.
 *
 * - TURSO_DATABASE_URL set (production on Vercel): connects to Turso (hosted SQLite)
 *   through the libSQL driver adapter.
 * - Otherwise: the built-in SQLite engine on DATABASE_URL (local `file:./dev.db`).
 *
 * Timestamps use unix-epoch milliseconds, the same format the built-in SQLite engine
 * writes, so data stays readable whichever path created it.
 */
export function createPrismaClient(options: Omit<Prisma.PrismaClientOptions, "adapter" | "datasources"> = {}) {
  const url = process.env.TURSO_DATABASE_URL;
  if (!url) return new PrismaClient(options);
  const adapter = new PrismaLibSQL({ url, authToken: process.env.TURSO_AUTH_TOKEN }, { timestampFormat: "unixepoch-ms" });
  return new PrismaClient({ ...options, adapter });
}
