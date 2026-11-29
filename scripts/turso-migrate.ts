// Applies prisma/migrations/*/migration.sql to the Turso database, in order, once each.
// `prisma migrate deploy` cannot talk to Turso directly, so this replaces it in production.
//
//   npm run db:deploy:turso      (reads TURSO_DATABASE_URL / TURSO_AUTH_TOKEN from .env.turso)
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { createClient } from "@libsql/client";

async function main() {
  const url = process.env.TURSO_DATABASE_URL;
  if (!url) throw new Error("TURSO_DATABASE_URL is not set (put it in .env.turso)");
  const client = createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN });

  await client.execute(
    "CREATE TABLE IF NOT EXISTS _turso_migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)",
  );
  const applied = new Set((await client.execute("SELECT name FROM _turso_migrations")).rows.map((r) => String(r.name)));

  const dir = path.join(process.cwd(), "prisma", "migrations");
  const names = (await readdir(dir, { withFileTypes: true }))
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();

  let count = 0;
  for (const name of names) {
    if (applied.has(name)) continue;
    const sql = await readFile(path.join(dir, name, "migration.sql"), "utf8");
    console.log(`→ applying ${name}`);
    await client.executeMultiple(sql);
    await client.execute({ sql: "INSERT INTO _turso_migrations (name) VALUES (?)", args: [name] });
    count++;
  }
  console.log(count ? `✓ ${count} migration(s) applied` : "✓ database is up to date");
  client.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
