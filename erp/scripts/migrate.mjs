// Applies db/migrations/*.sql in order, once each. `--reset` drops everything first (dev only).
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import postgres from "postgres";
import { loadEnv } from "./env.mjs";

loadEnv();
const sql = postgres(process.env.DATABASE_URL, { onnotice: () => {} });
const dir = join(import.meta.dirname, "..", "db", "migrations");

try {
  if (process.argv.includes("--reset")) {
    if (process.env.NODE_ENV === "production") throw new Error("refusing to reset in production");
    await sql.unsafe("drop schema public cascade; create schema public;");
    console.log("reset: public schema dropped");
  }
  await sql`create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())`;
  const done = new Set((await sql`select name from schema_migrations`).map((r) => r.name));
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
    if (done.has(file)) continue;
    await sql.begin(async (tx) => {
      await tx.unsafe(readFileSync(join(dir, file), "utf8"));
      await tx`insert into schema_migrations (name) values (${file})`;
    });
    console.log("applied", file);
  }
} finally {
  await sql.end();
}
