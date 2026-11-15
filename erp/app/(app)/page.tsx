import Link from "next/link";
import { requirePermission } from "@/lib/guard";
import { getDashboard } from "@/lib/data/dashboard";
import { fmtAED } from "@/lib/money";
import { Card, EmptyState, StatTile } from "@/components/ui";

export const metadata = { title: "Dashboard" };

export default async function Dashboard() {
  const user = await requirePermission("dashboard.view");
  const d = await getDashboard(user);
  const queues = [
    { title: "Material requests to approve", rows: d.mrToApprove.map((r) => ({ href: `/procurement/requests/${r.id}`, label: `${r.number} · ${r.project_code}` })) },
    { title: "Approved requests to order", rows: d.mrToOrder.map((r) => ({ href: `/procurement/requests/${r.id}`, label: `${r.number} · ${r.project_code}` })) },
    { title: "Draft purchase orders to confirm", rows: d.poToConfirm.map((r) => ({ href: `/purchase/${r.id}`, label: r.number })) },
    { title: "Deliveries expected", rows: d.poToReceive.map((r) => ({ href: `/purchase/${r.id}/receive`, label: `${r.number}${r.project_code ? " · " + r.project_code : ""}` })) },
    { title: "Draft invoices to post", rows: d.invToPost.map((r) => ({ href: `/accounting/invoices/${r.id}`, label: `${r.invoice_kind ?? "Invoice"} · ${fmtAED(r.amount_total)}` })) },
  ].filter((q) => q.rows.length > 0);

  return (
    <>
      <h1 className="mb-1 text-xl font-semibold">Good to see you, {user.fullName.split(" ")[0]}</h1>
      <p className="mb-5 text-sm text-muted">Here's where things stand.</p>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        <StatTile label="Active projects" value={d.k.active_projects} />
        <StatTile label="Contract value" value={fmtAED(d.k.contract_value)} hint="Active projects, excl. VAT" />
        <StatTile label="Committed" value={fmtAED(d.k.committed)} hint="Ordered, not yet received" />
        <StatTile label="Receivables" value={fmtAED(d.k.receivables)} />
        <StatTile label="Overdue" value={fmtAED(d.k.overdue)} tone={d.k.overdue > 0 ? "danger" : undefined} />
        <StatTile label="Open leads" value={d.k.open_leads} />
      </div>

      <h2 className="mb-3 mt-8 text-sm font-semibold">Waiting on you</h2>
      {queues.length === 0 ? (
        <EmptyState title="Nothing waiting on you" body="Approvals, orders to confirm and deliveries to receive will show up here." />
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {queues.map((q) => (
            <Card key={q.title} title={`${q.title} (${q.rows.length})`}>
              <ul className="flex flex-col gap-1 text-sm">
                {q.rows.map((r) => (
                  <li key={r.href}><Link className="text-primary hover:underline" href={r.href}>{r.label}</Link></li>
                ))}
              </ul>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
