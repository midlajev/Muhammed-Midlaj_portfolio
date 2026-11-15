import { ButtonLink, EmptyState } from "@/components/ui";

export default function NotFound() {
  return (
    <main className="px-4 py-16">
      <EmptyState title="Page not found" body="The link may be wrong, or the record was removed." action={<ButtonLink href="/">Go to dashboard</ButtonLink>} />
    </main>
  );
}
