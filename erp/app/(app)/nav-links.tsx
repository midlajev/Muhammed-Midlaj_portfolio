"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cx } from "@/components/ui";

type Group = { group: string; links: { href: string; label: string; built: boolean }[] };

export function NavLinks({ groups }: { groups: Group[] }) {
  const path = usePathname();
  const active = (href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(href + "/"));
  return (
    <nav aria-label="Main" className="flex flex-col gap-4">
      {groups.map((g) => (
        <div key={g.group}>
          <p className="px-2 pb-1 text-2xs font-semibold uppercase tracking-wider text-muted">{g.group}</p>
          <ul>
            {g.links.map((l) => (
              <li key={l.href}>
                <Link
                  href={l.href}
                  aria-current={active(l.href) ? "page" : undefined}
                  className={cx(
                    "flex items-center justify-between rounded-control px-2 py-1.5 text-sm",
                    active(l.href) ? "bg-primary-soft font-medium text-primary" : "text-ink-2 hover:bg-surface-2",
                  )}
                >
                  {l.label}
                  {!l.built && <span className="text-2xs text-muted">soon</span>}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}
