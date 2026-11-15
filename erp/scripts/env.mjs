// Minimal .env.local loader for scripts (Next.js loads it for the app itself).
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

export function loadEnv() {
  const file = join(import.meta.dirname, "..", ".env.local");
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2];
  }
}
