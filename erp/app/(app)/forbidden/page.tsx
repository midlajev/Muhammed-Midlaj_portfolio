import { ButtonLink, EmptyState, PageHeader } from "@/components/ui";

export const metadata = { title: "No access" };

export default function Forbidden() {
  return (
    <>
      <PageHeader title="No access" />
      <EmptyState
        title="Your role can't open this page"
        body="If you need it for your work, ask an administrator to change your role or add you to the project."
        action={<ButtonLink href="/">Back to dashboard</ButtonLink>}
      />
    </>
  );
}
