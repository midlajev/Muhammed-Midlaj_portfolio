import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/guard";
import { can } from "@/lib/permissions";
import { getPurchaseOrder } from "@/lib/data/procurement";
import { fmtAED, fmtQty, lineFils } from "@/lib/money";
import { fmtDate } from "@/lib/dates";
import { ActionForm, Submit } from "@/components/action-form";
import { ButtonLink, Card, PageHeader, Status, Table, Td, Th } from "@/components/ui";
import { poStatusAction } from "../../actions";

import { Flash } from "@/components/flash";

export default async function POPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ done?: string }> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const user = await requirePermission("po.view");
  const data = await getPurchaseOrder(user, id);
  if (!data) notFound();
  const { po, lines, receipts } = data;
  const open = lines.some((l) => l.qty_received < l.quantity);

  return (
    <>
      <PageHeader
        title={`Purchase order ${po.number}`}
        subtitle={<span className="inline-flex flex-wrap items-center gap-2"><Status value={po.state} /> {po.vendor_name}
          {po.project_id && <>· <Link className="text-primary hover:underline" href={`/projects/${po.project_id}`}>{po.project_code}</Link></>}
          {po.material_request_id && <>· from <Link className="text-primary hover:underline" href={`/procurement/requests/${po.material_request_id}`}>{po.mr_number}</Link></>}</span>}
        crumbs={[{ href: "/purchase", label: "Purchase orders" }]}
        actions={<>
          {po.state === "draft" && can(user.role, "po.confirm") && (
            <ActionForm action={poStatusAction}><input type="hidden" name="id" value={po.id} /><input type="hidden" name="intent" value="confirm" /><Submit>Confirm order</Submit></ActionForm>
          )}
          {po.state === "draft" && can(user.role, "po.edit") && (
            <ActionForm action={poStatusAction}><input type="hidden" name="id" value={po.id} /><input type="hidden" name="intent" value="cancel" /><Submit variant="secondary" confirm="Cancel this purchase order?">Cancel</Submit></ActionForm>
          )}
          {po.state === "purchase" && open && can(user.role, "stock.receive") && <ButtonLink variant="primary" href={`/purchase/${po.id}/receive`}>Receive goods</ButtonLink>}
        </>}
      />
      <Flash code={sp.done} />
      <div className="grid gap-4 xl:grid-cols-3">
        <Card title="Lines" className="xl:col-span-2">
          <Table caption="Order lines" head={<tr><Th>Item</Th><Th>Unit</Th><Th className="text-right">Ordered</Th><Th className="text-right">Received</Th><Th className="text-right">Unit price</Th><Th className="text-right">Amount</Th></tr>}
            foot={<>
              <tr><Td colSpan={5} className="text-right">Subtotal</Td><Td className="tabular text-right">{fmtAED(po.subtotal)}</Td></tr>
              <tr><Td colSpan={5} className="text-right">VAT</Td><Td className="tabular text-right">{fmtAED(po.vat_amount)}</Td></tr>
              <tr><Td colSpan={5} className="text-right">Total</Td><Td className="tabular text-right">{fmtAED(po.total)}</Td></tr>
            </>}>
            {lines.map((l) => (
              <tr key={l.id}>
                <Td>{l.product_name} <span className="text-xs text-muted">{l.sku}</span></Td><Td>{l.uom}</Td>
                <Td className="tabular text-right">{fmtQty(l.quantity)}</Td><Td className="tabular text-right">{fmtQty(l.qty_received)}</Td>
                <Td className="tabular text-right">{fmtAED(l.unit_price)}</Td><Td className="tabular text-right">{fmtAED(lineFils(l.quantity, l.unit_price))}</Td>
              </tr>
            ))}
          </Table>
        </Card>
        <div className="flex flex-col gap-4">
          <Card title="Delivery">
            <dl className="grid grid-cols-[7rem_1fr] gap-y-1 text-sm">
              <dt className="text-muted">Deliver to</dt><dd>{po.deliver_to ?? "—"}</dd>
              <dt className="text-muted">Bill control</dt><dd>{po.bill_control === "received" ? "Pay for received quantities" : "Pay for ordered quantities"}</dd>
              <dt className="text-muted">Confirmed</dt><dd>{fmtDate(po.confirmed_at)}</dd>
            </dl>
          </Card>
          <Card title="Receipts">
            {receipts.length === 0 ? <p className="text-sm text-muted">Nothing received yet.</p> : (
              <ul className="flex flex-col gap-1 text-sm">{receipts.map((r) => <li key={r.id} className="flex justify-between"><span>{r.number}</span><span className="text-xs text-muted">{fmtDate(r.done_at)}</span></li>)}</ul>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
