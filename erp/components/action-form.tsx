"use client";

import { useActionState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import type { ActionResult } from "@/lib/guard";
import { Alert, Button } from "./ui";

type ServerAction = (prev: ActionResult, form: FormData) => Promise<ActionResult>;

/** A form bound to a server action: shows its error or success message and disables the submit button while saving. */
export function ActionForm({ action, children, className, id }: { action: ServerAction; children: ReactNode; className?: string; id?: string }) {
  const [state, formAction] = useActionState(action, undefined);
  return (
    <form action={formAction} className={className} id={id}>
      {state?.error && <div className="mb-3"><Alert>{state.error}</Alert></div>}
      {state?.ok && <div className="mb-3"><Alert tone="success">{state.ok}</Alert></div>}
      {children}
    </form>
  );
}

export function Submit({ children, variant = "primary", pendingLabel = "Saving…", name, value, confirm }: {
  children: ReactNode; variant?: "primary" | "secondary" | "danger" | "ghost"; pendingLabel?: string; name?: string; value?: string; confirm?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <Button
      type="submit" variant={variant} disabled={pending} name={name} value={value} aria-busy={pending}
      onClick={confirm ? (e) => { if (!window.confirm(confirm)) e.preventDefault(); } : undefined}
    >
      {pending ? pendingLabel : children}
    </Button>
  );
}
