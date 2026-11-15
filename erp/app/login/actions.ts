"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { signIn, signOut } from "@/lib/auth";
import type { ActionResult } from "@/lib/guard";

const Login = z.object({ email: z.string().trim().email(), password: z.string().min(1) });

export async function loginAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const parsed = Login.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Enter your email and password." };
  if (!(await signIn(parsed.data.email, parsed.data.password))) return { error: "That email and password don't match an active account." };
  redirect("/");
}

export async function logoutAction(): Promise<void> {
  await signOut();
  redirect("/login");
}
