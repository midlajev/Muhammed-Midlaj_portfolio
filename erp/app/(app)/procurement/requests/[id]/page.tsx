import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/guard";
import { can } from "@/lib/permissions";
import { getMaterialRequest, listVendors } from "@/lib/data/procurement";
import { fmtQty } from "@/lib/money";
import { fmtDate } from "@/lib/dates";
import { ActionForm, Submit } from "@/components/action-form";
import { Card, Field, Input, PageHeader, Select, Status, Table, Td, Th } from "@/components/ui";
import { createPOAction, mrStatusAction } from "../../../actions";

import { Flash } from "@/components/flash";

export default async function MRPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ done?: string }> }) {
  const [{ id }, { done }] = await Promise.all([params, searchParams]);
  const user = await requirePermission("project.view");
  const data = await getMaterialRequest(user, id);
  if (!data) notFound();
  const { mr, lines, pos } = data;
  const open = lines.filter((l) => l.quantity > l.qty_ordered);
  const vendors = can(user.role, "po.edit") && ["approved", "partly_ordered"].includes(mr.status) && open.length ? await listVendors(user) : [];

  const StatusButton = ({ intent, label, variant = "primary" }: { intent: string; label: string; variant?: "primary" | "secondary" | "danger" }) => (
    <ActionForm action={mrStatusAction}><input type="hidden" name="id" value={mr.id} /><input type="hidden" name="intent" value={intent} /><Submit variant={variant}>{label}</Submit></ActionForm>
  );

  return (
    <>
      <PageHeader
        title={`Material request ${mr.number}`}
        subtitle={<span className="inline-flex flex-wrap items-center gap-2"><Status value={mr.status} /> <Link className="text-primary hover:underline" href={`/projects/${mr.project_id}`}>{mr.project_code}</Link> · needed by {fmtDate(mr.needed_by)} · by {mr.requested_by_name}</span>}
        crumbs={[{ href: "/procurement/requests", label: "Material requests" }]}
        actions={<>
          {mr.status === "draft" && can(user.role, "mr.create") && <StatusButton intent="submit" label="Submit for approval" />}
          {mr.status === "submitted" && can(user.role, "mr.approve") && <><StatusButton intent="approve" label="Approve" /><StatusButton intent="reject" label="Reject" variant="secondary" /></>}
          {["draft", "submitted"].includes(mr.status) && can(user.role, "mr.create") && <StatusButton intent="cancel" label="Cancel request" variant="secondary" />}
        </>}
      />
      <Flash code={done} />
      <div className="grid gap-4 xl:grid-cols-3">
        <Card title="Items" className="xl:col-span-2">
          <Table caption="Requested items" head={<tr><Th>Item</Th><Th>Unit</Th><Th className="text-right">Requested</Th><Th className="text-right">Ordered</Th></tr>}>
            {lines.map((l) => (
              <tr key={l.id}><Td>{l.product_name} <span className="text-xs text-muted">{l.sku}</span></Td><Td>{l.uom}</Td>
                <Td className="tabular text-right">{fmtQty(l.quantity)}</Td><Td className="tabular text-right">{fmtQty(l.qty_ordered)}</Td></tr>
            ))}
          </Table>
          {mr.notes && <p className="mt-3 text-sm"><span className="text-muted">Notes:</span> {mr.notes}</p>}
        </Card>
        <div className="flex flex-col gap-4">
          {vendors.length > 0 && (
            <Card title="Create purchase order">
              <ActionForm action={createPOAction} className="flex flex-col gap-3">
                <input type="hidden" name="mr_id" value={mr.id} />
                <Field label="Vendor" htmlFor="vendor_id">
                  <Select id="vendor_id" name="vendor_id" required defaultValue="">
                    <option value="" disabled>Choose a vendor…</option>
                    {vendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
                  </Select>
                </Field>
                {open.map((l) => (
                  <Field key={l.id} label={`${l.product_name}: ${fmtQty(l.quantity - l.qty_ordered)} ${l.uom}, unit price (AED, excl. VAT)`} htmlFor={`price-${l.id}`}>
                    <Input id={`price-${l.id}`} name={`price:${l.id}`} inputMode="decimal" defaultValue={(l.standard_cost / 100).toFixed(2)} required />
                  </Field>
                ))}
                <p className="text-xs text-muted">Delivers to the project's site. Comparing several vendor quotes comes in a later milestone.</p>
                <div><Submit>Create draft PO</Submit></div>
              </ActionForm>
            </Card>
          )}
          <Card title="Purchase orders">
            {pos.length === 0 ? <p className="text-sm text-muted">None yet.</p> : (
              <ul className="flex flex-col gap-1 text-sm">
                {pos.map((o) => <li key={o.id} className="flex items-center justify-between gap-2"><Link className="text-primary hover:underline" href={`/purchase/${o.id}`}>{o.number}</Link><span className="truncate text-xs text-muted">{o.vendor_name}</span><Status value={o.state} /></li>)}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
