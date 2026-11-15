import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

const BTN = {
  primary: "bg-primary text-primary-ink hover:opacity-90",
  secondary: "bg-surface text-ink border border-line hover:bg-surface-2",
  ghost: "text-ink-2 hover:bg-surface-2",
  danger: "bg-danger text-primary-ink hover:opacity-90",
} as const;
type BtnVariant = keyof typeof BTN;
const btnBase =
  "inline-flex items-center justify-center gap-2 rounded-control px-3.5 py-2 text-sm font-medium transition disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap";

export function Button({ variant = "primary", className, ...p }: ComponentProps<"button"> & { variant?: BtnVariant }) {
  return <button className={cx(btnBase, BTN[variant], className)} {...p} />;
}

export function ButtonLink({ variant = "secondary", className, ...p }: ComponentProps<typeof Link> & { variant?: BtnVariant }) {
  return <Link className={cx(btnBase, BTN[variant], className)} {...p} />;
}

const control =
  "rounded-control border border-line bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted disabled:bg-surface-2 aria-[invalid=true]:border-danger";
// Full width unless the caller sets a width (w-24, w-32, ...): two width classes would fight.
const sized = (className?: string) => cx(control, !/(^|\s)w-/.test(className ?? "") && "w-full", className);

export const Input = ({ className, ...p }: ComponentProps<"input">) => <input className={sized(className)} {...p} />;
export const Select = ({ className, ...p }: ComponentProps<"select">) => <select className={sized(className)} {...p} />;
export const Textarea = ({ className, ...p }: ComponentProps<"textarea">) => <textarea className={cx(sized(className), "min-h-20")} {...p} />;

export function Field({ label, hint, children, htmlFor, className }: { label: string; hint?: string; children: ReactNode; htmlFor: string; className?: string }) {
  return (
    <div className={cx("flex flex-col gap-1", className)}>
      <label htmlFor={htmlFor} className="text-sm font-medium text-ink-2">{label}</label>
      {children}
      {hint && <p className="text-xs text-muted">{hint}</p>}
    </div>
  );
}

export function Card({ title, actions, children, className, id }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; id?: string }) {
  return (
    <section id={id} className={cx("min-w-0 rounded-card border border-line bg-surface", className)}>
      {(title || actions) && (
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
          {title && <h2 className="text-sm font-semibold">{title}</h2>}
          {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
        </header>
      )}
      <div className="p-4">{children}</div>
    </section>
  );
}

export function PageHeader({ title, subtitle, actions, crumbs }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; crumbs?: { href: string; label: string }[] }) {
  return (
    <div className="mb-5 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
      <div className="min-w-0">
        {crumbs && (
          <nav aria-label="Breadcrumb" className="mb-1 text-xs text-muted">
            {crumbs.map((c, i) => (
              <span key={c.href}>
                {i > 0 && " / "}
                <Link href={c.href} className="hover:underline">{c.label}</Link>
              </span>
            ))}
          </nav>
        )}
        <h1 className="break-words text-xl font-semibold">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

const TONE = {
  neutral: "bg-surface-2 text-ink-2",
  info: "bg-primary-soft text-primary",
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning",
  danger: "bg-danger-soft text-danger",
} as const;
export type Tone = keyof typeof TONE;

export function Badge({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return <span className={cx("inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium", TONE[tone])}>{children}</span>;
}

/** One place that maps every document status to a label and colour. */
const STATUS: Record<string, [string, Tone]> = {
  new: ["New", "info"], site_visit: ["Site visit", "info"], estimating: ["Estimating", "info"], quoted: ["Quoted", "warning"], won: ["Won", "success"], lost: ["Lost", "neutral"],
  draft: ["Draft", "neutral"], approved: ["Approved", "success"], superseded: ["Superseded", "neutral"],
  sent: ["Sent", "info"], signed: ["Signed", "success"], expired: ["Expired", "danger"], cancelled: ["Cancelled", "neutral"],
  submitted: ["Submitted", "warning"], partly_ordered: ["Partly ordered", "info"], ordered: ["Ordered", "success"], rejected: ["Rejected", "danger"],
  to_approve: ["To approve", "warning"], purchase: ["Confirmed", "success"], locked: ["Locked", "neutral"],
  ready: ["Ready", "info"], done: ["Done", "success"],
  posted: ["Posted", "success"], not_paid: ["Not paid", "warning"], in_payment: ["In payment", "info"], partial: ["Partly paid", "info"], paid: ["Paid", "success"], reversed: ["Reversed", "neutral"],
  on_track: ["On track", "success"], at_risk: ["At risk", "warning"], off_track: ["Off track", "danger"], on_hold: ["On hold", "neutral"],
  mobilising: ["Mobilising", "info"], permits: ["Permits", "warning"], on_site: ["On site", "success"], handover: ["Handover", "info"], defects_liability: ["Defects liability", "neutral"], closed: ["Closed", "neutral"],
};
export function Status({ value }: { value: string }) {
  const [label, tone] = STATUS[value] ?? [value.replace(/_/g, " "), "neutral" as Tone];
  return <Badge tone={tone}>{label}</Badge>;
}

export function StatTile({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: ReactNode; tone?: Tone }) {
  return (
    <div className="rounded-card border border-line bg-surface p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-muted">{label}</p>
      <p className={cx("tabular mt-1 text-lg font-semibold", tone === "danger" && "text-danger", tone === "success" && "text-success", tone === "warning" && "text-warning")}>{value}</p>
      {hint && <p className="mt-0.5 text-xs text-muted">{hint}</p>}
    </div>
  );
}

export function EmptyState({ title, body, action }: { title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-card border border-dashed border-line px-6 py-10 text-center">
      <p className="font-medium">{title}</p>
      {body && <p className="max-w-md text-sm text-muted">{body}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function Alert({ tone = "danger", children }: { tone?: Tone; children: ReactNode }) {
  return <div role={tone === "danger" ? "alert" : "status"} className={cx("rounded-control px-3 py-2 text-sm", TONE[tone])}>{children}</div>;
}

/** Responsive table: scrolls sideways inside its card on narrow screens, never the page. */
export function Table({ head, children, foot, caption }: { head: ReactNode; children: ReactNode; foot?: ReactNode; caption?: string }) {
  return (
    <div className="-mx-4 overflow-x-auto px-4">
      <table className="w-full min-w-max border-collapse text-sm">
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead className="border-b border-line text-left text-xs uppercase tracking-wide text-muted">{head}</thead>
        <tbody className="[&>tr]:border-b [&>tr]:border-line [&>tr:last-child]:border-0">{children}</tbody>
        {foot && <tfoot className="border-t-2 border-line font-semibold">{foot}</tfoot>}
      </table>
    </div>
  );
}
export const Th = ({ className, ...p }: ComponentProps<"th">) => <th className={cx("px-2 py-2 font-medium", className)} {...p} />;
export const Td = ({ className, ...p }: ComponentProps<"td">) => <td className={cx("px-2 py-2 align-top", className)} {...p} />;

export function Progress({ value, max, tone }: { value: number; max: number; tone?: Tone }) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  const over = max > 0 && value > max;
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
      <div className={cx("h-full rounded-full", over || tone === "danger" ? "bg-danger" : tone === "warning" ? "bg-warning" : "bg-primary")} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx("animate-pulse rounded-control bg-surface-2", className)} />;
}

export { cx };
