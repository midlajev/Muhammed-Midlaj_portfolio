import { requirePermission } from "@/lib/guard";
import { stockOnHand } from "@/lib/data/procurement";
import { fmtAED, fmtQty } from "@/lib/money";
import { Card, EmptyState, PageHeader, Table, Td, Th } from "@/components/ui";

export const metadata = { title: "Stock" };

export default async function StockPage() {
  const user = await requirePermission("stock.view");
  const rows = await stockOnHand(user);
  const total = rows.reduce((s, r) => s + Number(r.value), 0);
  return (
    <>
      <PageHeader title="Stock" subtitle={`On hand at the main store and on project sites · value ${fmtAED(total)}`} />
      {rows.length === 0 ? <EmptyState title="No stock on hand" body="Stock appears here when goods are received into the store or a site." /> : (
        <Card>
          <Table caption="Stock on hand" head={<tr><Th>Location</Th><Th>Item</Th><Th className="text-right">Quantity</Th><Th>Unit</Th><Th className="text-right">Value</Th></tr>}>
            {rows.map((r, i) => (
              <tr key={i}>
                <Td>{r.location_name}{r.project_code && <span className="text-xs text-muted"> · {r.project_code}</span>}</Td>
                <Td>{r.product_name} <span className="text-xs text-muted">{r.sku}</span></Td>
                <Td className="tabular text-right">{fmtQty(r.quantity)}</Td><Td>{r.uom}</Td>
                <Td className="tabular text-right">{fmtAED(Math.round(Number(r.value)))}</Td>
              </tr>
            ))}
          </Table>
        </Card>
      )}
    </>
  );
}
