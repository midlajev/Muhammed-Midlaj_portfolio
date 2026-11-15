import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/guard";
import { getPurchaseOrder } from "@/lib/data/procurement";
import { fmtQty } from "@/lib/money";
import { ActionForm, Submit } from "@/components/action-form";
import { Card, EmptyState, Input, PageHeader, Table, Td, Th } from "@/components/ui";
import { receiveAction } from "../../../actions";

export const metadata = { title: "Receive goods" };

export default async function ReceivePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requirePermission("stock.receive");
  const data = await getPurchaseOrder(user, id);
  if (!data) notFound();
  const { po, lines } = data;
  const open = lines.filter((l) => l.qty_received < l.quantity);
  const crumbs = [{ href: "/purchase", label: "Purchase orders" }, { href: `/purchase/${po.id}`, label: po.number }];

  if (po.state !== "purchase" || open.length === 0) {
    return (<><PageHeader title={`Receive ${po.number}`} crumbs={crumbs} />
      <EmptyState title={po.state !== "purchase" ? "This order isn't confirmed" : "Everything is already received"} body="There's nothing to receive on this order right now." /></>);
  }
  return (
    <>
      <PageHeader title={`Receive ${po.number}`} subtitle={`${po.vendor_name} · into ${po.deliver_to}`} crumbs={crumbs} />
      <Card className="max-w-3xl">
        <ActionForm action={receiveAction} className="flex flex-col gap-4">
          <input type="hidden" name="po_id" value={po.id} />
          <Table caption="Quantities received" head={<tr><Th>Item</Th><Th>Unit</Th><Th className="text-right">Still open</Th><Th className="text-right">Received now</Th></tr>}>
            {open.map((l) => {
              const remaining = l.quantity - l.qty_received;
              return (
                <tr key={l.id}>
                  <Td>{l.product_name}</Td><Td>{l.uom}</Td><Td className="tabular text-right">{fmtQty(remaining)}</Td>
                  <Td className="text-right"><Input aria-label={`Received now: ${l.product_name}`} className="ml-auto w-28 text-right" name={`qty:${l.id}`} type="number" min={0} max={remaining} step="any" defaultValue={remaining} /></Td>
                </tr>
              );
            })}
          </Table>
          <p className="text-xs text-muted">Count what actually arrived in good condition. Anything not received stays open on the order.</p>
          <div><Submit pendingLabel="Receiving…">Confirm receipt</Submit></div>
        </ActionForm>
      </Card>
    </>
  );
}
