import "server-only";
import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { sql } from "./db";
import type { Role } from "./permissions";

// Local email + password sessions for the slice. Swap for Supabase Auth later:
// only this file changes (getUser / signIn / signOut keep their signatures).

const COOKIE = "erp_session";
const SESSION_HOURS = 12;

export type SessionUser = {
  id: string;
  companyId: string;
  email: string;
  fullName: string;
  role: Role;
};

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

export function verifyPassword(password: string, stored: string): boolean {
  const [scheme, saltHex, hashHex] = stored.split("$");
  if (scheme !== "scrypt" || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, "hex");
  const actual = scryptSync(password, Buffer.from(saltHex, "hex"), expected.length);
  return timingSafeEqual(actual, expected);
}

export async function signIn(email: string, password: string): Promise<boolean> {
  const [row] = await sql<{ id: string; password_hash: string }[]>`
    select u.id, c.password_hash from users u join local_credentials c on c.user_id = u.id
     where lower(u.email) = lower(${email}) and u.active`;
  // Always run scrypt so a wrong email takes as long as a wrong password.
  const ok = verifyPassword(password, row?.password_hash ?? "scrypt$00$00");
  if (!row || !ok) return false;
  const token = randomBytes(32).toString("base64url");
  await sql`insert into sessions (user_id, token_hash, expires_at)
            values (${row.id}, ${sha256(token)}, now() + make_interval(hours => ${SESSION_HOURS}))`;
  (await cookies()).set(COOKIE, token, {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: SESSION_HOURS * 3600,
  });
  return true;
}

export async function signOut(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await sql`delete from sessions where token_hash = ${sha256(token)}`;
  jar.delete(COOKIE);
}

export const getUser = cache(async (): Promise<SessionUser | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const [u] = await sql<SessionUser[]>`
    select u.id, u.company_id as "companyId", u.email, u.full_name as "fullName", u.role
      from sessions s join users u on u.id = s.user_id
     where s.token_hash = ${sha256(token)} and s.expires_at > now() and u.active`;
  return u ?? null;
});

/** Use at the top of every page and server action. */
export async function requireUser(): Promise<SessionUser> {
  const u = await getUser();
  if (!u) redirect("/login");
  return u;
}
