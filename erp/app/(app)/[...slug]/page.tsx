import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/guard";
import { SCREENS } from "@/lib/screens";
import { ButtonLink, EmptyState, PageHeader } from "@/components/ui";

// Placeholder for every screen in the recon inventory that isn't built yet.
// Built screens have their own route files, which take precedence over this one.
function match(path: string) {
  return SCREENS.find((s) => {
    if (s.built) return false;
    const re = new RegExp("^" + s.path.replace(/#.*$/, "").replace(/\[[^\]]+\]/g, "[^/]+") + "$");
    return re.test(path);
  });
}

export default async function Placeholder({ params }: { params: Promise<{ slug: string[] }> }) {
  const { slug } = await params;
  const screen = match("/" + slug.join("/"));
  if (!screen) notFound();
  await requirePermission(screen.perm);
  return (
    <>
      <PageHeader title={screen.title} subtitle={`${screen.id} · ${screen.summary}`} />
      <EmptyState
        title="This screen is planned but not built yet"
        body="It's part of a later milestone in the build order (replica/architecture.md). Nothing here stores data yet."
        action={<ButtonLink href="/">Back to dashboard</ButtonLink>}
      />
    </>
  );
}
