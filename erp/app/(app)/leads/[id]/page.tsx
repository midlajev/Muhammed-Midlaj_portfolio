import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/guard";
import { can } from "@/lib/permissions";
import { getLead } from "@/lib/data/sales";
import { fmtAED } from "@/lib/money";
import { fmtDate } from "@/lib/dates";
import { ActionForm, Submit } from "@/components/action-form";
import { Card, EmptyState, Field, Input, PageHeader, Select, Status, Table, Td, Th } from "@/components/ui";
import { createEstimateAction, setLeadStageAction } from "../../actions";

export default async function LeadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requirePermission("lead.view");
  const data = await getLead(user, id);
  if (!data) notFound();
  const { lead, estimates } = data;
  const edit = can(user.role, "lead.edit");

  const newEstimate = edit && can(user.role, "estimate.edit") && lead.stage !== "won" && lead.stage !== "lost" ? (
    <ActionForm action={createEstimateAction}>
      <input type="hidden" name="lead_id" value={lead.id} />
      <Submit pendingLabel="Creating…">{estimates.length ? "New estimate version" : "Start BOQ estimate"}</Submit>
    </ActionForm>
  ) : null;

  return (
    <>
      <PageHeader title={lead.title} subtitle={<span className="inline-flex items-center gap-2"><Status value={lead.stage} /> {lead.client_name ?? "No client yet"}</span>}
        crumbs={[{ href: "/leads", label: "Leads" }]} actions={newEstimate} />
      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Details" className="lg:col-span-1">
          <dl className="grid grid-cols-[8rem_1fr] gap-x-3 gap-y-2 text-sm">
            <dt className="text-muted">Contact</dt><dd className="break-words">{lead.contact_name ?? "—"} {lead.contact_phone && <span className="text-muted">· {lead.contact_phone}</span>}</dd>
            <dt className="text-muted">Site</dt><dd className="break-words">{lead.site_address ?? "—"}</dd>
            <dt className="text-muted">Scope</dt><dd className="break-words">{lead.scope ?? "—"}</dd>
            <dt className="text-muted">Budget</dt><dd className="tabular">{lead.est_budget ? fmtAED(lead.est_budget) : "—"}</dd>
            <dt className="text-muted">Source</dt><dd>{lead.source ?? "—"}</dd>
            <dt className="text-muted">Owner</dt><dd>{lead.owner_name ?? "—"}</dd>
            {lead.lost_reason && (<><dt className="text-muted">Lost because</dt><dd>{lead.lost_reason}</dd></>)}
          </dl>
          {edit && (
            <ActionForm action={setLeadStageAction} className="mt-4 flex flex-col gap-3 border-t border-line pt-4">
              <input type="hidden" name="id" value={lead.id} />
              <Field label="Move to stage" htmlFor="stage">
                <Select id="stage" name="stage" defaultValue={lead.stage}>
                  {["new", "site_visit", "estimating", "quoted", "won", "lost"].map((s) => <option key={s} value={s}>{s.replace("_", " ")}</option>)}
                </Select>
              </Field>
              <Field label="Reason (if lost)" htmlFor="lost_reason"><Input id="lost_reason" name="lost_reason" /></Field>
              <div><Submit variant="secondary">Update stage</Submit></div>
            </ActionForm>
          )}
        </Card>

        <Card title="Estimates and quotations" className="lg:col-span-2">
          {estimates.length === 0 ? (
            <EmptyState title="No estimate yet" body="Build the BOQ from your rate library. The approved version becomes the quotation." action={newEstimate} />
          ) : (
            <Table caption="Estimates" head={<tr><Th>Version</Th><Th>Status</Th><Th className="text-right">Cost</Th><Th className="text-right">Sell (excl. VAT)</Th><Th>Quotation</Th><Th>Updated</Th></tr>}>
              {estimates.map((e) => (
                <tr key={e.id}>
                  <Td><Link className="font-medium text-primary hover:underline" href={`/estimates/${e.id}`}>v{e.version}</Link></Td>
                  <Td><Status value={e.status} /></Td>
                  <Td className="tabular text-right">{fmtAED(e.total_cost)}</Td>
                  <Td className="tabular text-right">{fmtAED(e.total_sell)}</Td>
                  <Td>{e.quotation_id ? <Link className="text-primary hover:underline" href={`/quotations/${e.quotation_id}`}>{e.quotation_number}</Link> : "—"}
                    {e.quotation_status && <span className="ml-2"><Status value={e.quotation_status} /></span>}</Td>
                  <Td>{fmtDate(e.updated_at)}</Td>
                </tr>
              ))}
            </Table>
          )}
        </Card>
      </div>
    </>
  );
}
