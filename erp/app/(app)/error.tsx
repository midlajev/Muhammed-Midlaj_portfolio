"use client";

import { Button, EmptyState } from "@/components/ui";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <EmptyState
      title="This page couldn't load"
      body="Nothing you had saved is lost. Try again; if it keeps happening, tell an administrator."
      action={<Button onClick={reset}>Try again</Button>}
    />
  );
}
