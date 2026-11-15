import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { ActionForm, Submit } from "@/components/action-form";
import { Field, Input } from "@/components/ui";
import { loginAction } from "./actions";

export const metadata = { title: "Sign in" };

export default async function LoginPage() {
  if (await getUser()) redirect("/");
  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm rounded-card border border-line bg-surface p-6">
        <h1 className="text-lg font-semibold">Sign in</h1>
        <p className="mt-1 text-sm text-muted">Use your work email.</p>
        <ActionForm action={loginAction} className="mt-5 flex flex-col gap-4">
          <Field label="Email" htmlFor="email">
            <Input id="email" name="email" type="email" autoComplete="username" required autoFocus />
          </Field>
          <Field label="Password" htmlFor="password">
            <Input id="password" name="password" type="password" autoComplete="current-password" required />
          </Field>
          <Submit pendingLabel="Signing in…">Sign in</Submit>
        </ActionForm>
        {process.env.NODE_ENV !== "production" && (
          <p className="mt-5 text-xs text-muted">Demo: pm@demo.local, purchase@, site@, stores@, accounts@, owner@ — password demo1234</p>
        )}
      </div>
    </main>
  );
}
