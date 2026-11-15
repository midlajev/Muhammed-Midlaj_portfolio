import Link from "next/link";
import { requirePermission } from "@/lib/guard";
import { listPurchaseOrders } from "@/lib/data/procurement";
import { fmtAED } from "@/lib/money";
import { fmtDate } from "@/lib/dates";
import { Card, EmptyState, PageHeader, StatTile, Status, Table, Td, Th } from "@/components/ui";

export const metadata = { title: "Purchase orders" };

export default async function POList() {
  const user = await requirePermission("po.view");
  const rows = await listPurchaseOrders(user);
  const drafts = rows.filter((r) => r.state === "draft").length;
  const toReceive = rows.filter((r) => r.state === "purchase" && Number(r.qty_received) < Number(r.qty)).length;
  return (
    <>
      <PageHeader title="Purchase orders" subtitle="Orders are created from approved material requests." />
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile label="Drafts to confirm" value={drafts} />
        <StatTile label="Awaiting delivery" value={toReceive} />
      </div>
      {rows.length === 0 ? <EmptyState title="No purchase orders" body="Approve a material request, then create the order from it." /> : (
        <Card>
          <Table caption="Purchase orders" head={<tr><Th>Number</Th><Th>Vendor</Th><Th>Project</Th><Th>Status</Th><Th>Received</Th><Th className="text-right">Total incl. VAT</Th><Th>Created</Th></tr>}>
            {rows.map((r) => (
              <tr key={r.id}>
                <Td><Link className="font-medium text-primary hover:underline" href={`/purchase/${r.id}`}>{r.number}</Link></Td>
                <Td className="max-w-64 truncate">{r.vendor_name}</Td>
                <Td>{r.project_code ?? "Store"}</Td>
                <Td><Status value={r.state} /></Td>
                <Td className="tabular">{Number(r.qty) > 0 ? `${Math.round((Number(r.qty_received) / Number(r.qty)) * 100)}%` : "—"}</Td>
                <Td className="tabular text-right">{fmtAED(r.total)}</Td>
                <Td>{fmtDate(r.created_at)}</Td>
              </tr>
            ))}
          </Table>
        </Card>
      )}
    </>
  );
}
