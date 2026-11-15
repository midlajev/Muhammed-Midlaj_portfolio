import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { can, ROLE_LABEL } from "@/lib/permissions";
import { SCREENS } from "@/lib/screens";
import { logoutAction } from "../login/actions";
import { NavLinks } from "./nav-links";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const items = SCREENS.filter((s) => s.nav && can(user.role, s.perm));
  const groups = [...new Set(items.map((s) => s.group))].map((g) => ({
    group: g,
    links: items.filter((s) => s.group === g).map((s) => ({ href: s.path, label: s.title, built: s.built })),
  }));

  const nav = <NavLinks groups={groups} />;
  return (
    <div className="min-h-dvh md:grid md:grid-cols-[15rem_1fr]">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-10 focus:rounded-control focus:bg-surface focus:px-3 focus:py-2">Skip to content</a>

      {/* Desktop sidebar */}
      <aside className="no-print hidden border-r border-line bg-surface md:flex md:min-h-dvh md:flex-col">
        <div className="border-b border-line px-4 py-4">
          <Link href="/" className="font-semibold">Interiors ERP</Link>
        </div>
        <div className="flex-1 overflow-y-auto px-2 py-3">{nav}</div>
        <UserBox name={user.fullName} role={ROLE_LABEL[user.role]} />
      </aside>

      {/* Mobile header with a disclosure menu (works without JavaScript) */}
      <header className="no-print border-b border-line bg-surface md:hidden">
        <details className="group">
          <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3">
            <span className="font-semibold">Interiors ERP</span>
            <span className="text-sm text-ink-2">Menu</span>
          </summary>
          <div className="border-t border-line px-2 py-3">{nav}</div>
          <UserBox name={user.fullName} role={ROLE_LABEL[user.role]} />
        </details>
      </header>

      <main id="main" className="min-w-0 px-4 py-6 md:px-8">{children}</main>
    </div>
  );
}

function UserBox({ name, role }: { name: string; role: string }) {
  return (
    <div className="flex items-center justify-between gap-2 border-t border-line px-4 py-3">
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">{name}</p>
        <p className="text-xs text-muted">{role}</p>
      </div>
      <form action={logoutAction}>
        <button className="rounded-control px-2 py-1 text-xs text-ink-2 hover:bg-surface-2">Sign out</button>
      </form>
    </div>
  );
}
