import "server-only";
import { redirect } from "next/navigation";
import { requireUser, type SessionUser } from "./auth";
import { can, type Action } from "./permissions";

/** For pages: signed in and allowed, else /login or /forbidden. */
export async function requirePermission(action: Action): Promise<SessionUser> {
  const user = await requireUser();
  if (!can(user.role, action)) redirect(`/forbidden?need=${encodeURIComponent(action)}`);
  return user;
}

export class ForbiddenError extends Error {}

/** For server actions: throws, and the action wrapper turns it into a form error. */
export function authorize(user: SessionUser, action: Action): void {
  if (!can(user.role, action)) throw new ForbiddenError("You don't have permission to do that.");
}

export type ActionResult = { error?: string; ok?: string } | undefined;

/** Wraps a server action body so validation and permission errors show on the form. */
export async function run(body: () => Promise<ActionResult | void>): Promise<ActionResult> {
  try {
    return (await body()) ?? undefined;
  } catch (e) {
    // Next.js uses thrown errors for redirect()/notFound(); let those through.
    if (e && typeof e === "object" && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_")) throw e;
    if (e instanceof ForbiddenError) return { error: e.message };
    if (e && typeof e === "object" && "issues" in e) {
      const issues = (e as { issues: { path: (string | number)[]; message: string }[] }).issues;
      return { error: issues.map((i) => (i.path.length ? `${i.path.join(".")}: ` : "") + i.message).join("; ") };
    }
    if (e instanceof UserError) return { error: e.message };
    const code = e && typeof e === "object" && "code" in e ? String((e as { code: unknown }).code) : "";
    // Rules enforced by the database (schema.sql triggers and constraints).
    if (code === "P0001") return { error: (e as Error).message };
    if (code === "23505") return { error: "That already exists (duplicate). Refresh the page and check before trying again." };
    if (code === "23P01") return { error: "That overlaps an existing record." };
    console.error(e);
    return { error: "Something went wrong. Nothing was saved. Try again, or tell an administrator if it keeps happening." };
  }
}

/** An error whose message is safe to show the user. */
export class UserError extends Error {}
