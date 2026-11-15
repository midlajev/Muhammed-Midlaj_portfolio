import Link from "next/link";
import { requirePermission } from "@/lib/guard";
import { listInvoices } from "@/lib/data/invoicing";
import { fmtAED } from "@/lib/money";
import { fmtDate } from "@/lib/dates";
import { Card, EmptyState, PageHeader, Status, Table, Td, Th } from "@/components/ui";

export const metadata = { title: "Client invoices" };

export default async function InvoiceList() {
  const user = await requirePermission("invoice.view");
  const rows = await listInvoices(user);
  return (
    <>
      <PageHeader title="Client invoices" subtitle="Drafted from a project's payment milestones." />
      {rows.length === 0 ? <EmptyState title="No invoices yet" body="Open a project and use 'Invoice advance' on its payment milestones." /> : (
        <Card>
          <Table caption="Client invoices" head={<tr><Th>Number</Th><Th>Client</Th><Th>Project</Th><Th>Type</Th><Th>Status</Th><Th>Date</Th><Th>Due</Th><Th className="text-right">Total</Th><Th className="text-right">Open</Th></tr>}>
            {rows.map((r) => (
              <tr key={r.id}>
                <Td><Link className="font-medium text-primary hover:underline" href={`/accounting/invoices/${r.id}`}>{r.number ?? "Draft"}</Link></Td>
                <Td className="max-w-56 truncate">{r.client_name}</Td>
                <Td>{r.project_code ?? "—"}</Td>
                <Td className="capitalize">{r.invoice_kind ?? "—"}</Td>
                <Td><Status value={r.state === "posted" ? r.payment_state : r.state} /></Td>
                <Td>{fmtDate(r.move_date)}</Td><Td>{fmtDate(r.due_date)}</Td>
                <Td className="tabular text-right">{fmtAED(r.amount_total)}</Td>
                <Td className="tabular text-right">{r.state === "posted" ? fmtAED(r.amount_residual) : "—"}</Td>
              </tr>
            ))}
          </Table>
        </Card>
      )}
    </>
  );
}
