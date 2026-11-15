import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/guard";
import { can, ROLE_LABEL, type Role } from "@/lib/permissions";
import { getProjectOverview, listUsers } from "@/lib/data/projects";
import { fmtAED } from "@/lib/money";
import { fmtDate } from "@/lib/dates";
import { ActionForm, Submit } from "@/components/action-form";
import { ButtonLink, Card, EmptyState, PageHeader, Progress, Select, StatTile, Status, Table, Td, Th } from "@/components/ui";
import { addMemberAction, draftAdvanceAction, setPhaseAction } from "../../actions";

const HEAD_LABEL: Record<string, string> = { material: "Materials", labour: "Labour", subcontract: "Subcontract", overhead: "Overheads", other: "Other" };

export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requirePermission("project.view");
  const data = await getProjectOverview(user, id);
  if (!data) notFound();
  const { project: p, heads, totals, milestones, mrs, pos, invoices, members, forecastMargin } = data;
  const users = can(user.role, "project.edit") ? await listUsers(user) : [];
  const marginPct = p.contract_value > 0 ? (forecastMargin / p.contract_value) * 100 : 0;

  return (
    <>
      <PageHeader
        title={`${p.code} · ${p.name}`}
        subtitle={<span className="inline-flex flex-wrap items-center gap-2"><Status value={p.phase} /><Status value={p.health} /> {p.client_name} · PM {p.pm_name ?? "—"} · {fmtDate(p.start_date)} to {fmtDate(p.end_date)}</span>}
        crumbs={[{ href: "/projects", label: "Projects" }]}
        actions={can(user.role, "mr.create") ? <ButtonLink variant="primary" href={`/procurement/requests/new?project=${p.id}`}>Request materials</ButtonLink> : null}
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <StatTile label="Contract value" value={fmtAED(p.contract_value)} hint="Excl. VAT" />
        <StatTile label="Budget" value={fmtAED(totals.budget)} hint="From the BOQ" />
        <StatTile label="Actual cost" value={fmtAED(totals.actual)} hint={`+ ${fmtAED(totals.committed)} committed`} />
        <StatTile label="Forecast margin" value={`${fmtAED(forecastMargin)}`} hint={`${marginPct.toFixed(1)}% of contract`} tone={forecastMargin < 0 ? "danger" : "success"} />
        <StatTile label="Billed to client" value={fmtAED(totals.billed)} hint="Posted invoices, incl. VAT" />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card title="Budget vs committed vs actual" className="xl:col-span-2" id="budget">
          {heads.length === 0 ? <EmptyState title="No budget" body="This project has no budget lines." /> : (
            <Table caption="Budget by cost head" head={<tr><Th>Cost head</Th><Th className="text-right">Budget</Th><Th className="text-right">Committed</Th><Th className="text-right">Actual</Th><Th className="text-right">Remaining</Th><Th className="min-w-32">Used</Th></tr>}
              foot={<tr><Td>Total</Td><Td className="tabular text-right">{fmtAED(totals.budget)}</Td><Td className="tabular text-right">{fmtAED(totals.committed)}</Td><Td className="tabular text-right">{fmtAED(totals.actual)}</Td><Td className="tabular text-right">{fmtAED(totals.budget - totals.actual - totals.committed)}</Td><Td /></tr>}>
              {heads.map((h) => {
                const remaining = h.budget - h.actual - h.committed;
                return (
                  <tr key={h.head}>
                    <Td>{HEAD_LABEL[h.head]}</Td>
                    <Td className="tabular text-right">{fmtAED(h.budget)}</Td>
                    <Td className="tabular text-right">{fmtAED(h.committed)}</Td>
                    <Td className="tabular text-right">{fmtAED(h.actual)}</Td>
                    <Td className={`tabular text-right ${remaining < 0 ? "text-danger" : ""}`}>{fmtAED(remaining)}</Td>
                    <Td><Progress value={h.actual + h.committed} max={h.budget} /></Td>
                  </tr>
                );
              })}
            </Table>
          )}
          <p className="mt-3 text-xs text-muted">Committed is ordered but not yet received. Actual is received at site (materials) or billed (services).</p>
        </Card>

        <Card title="Payment milestones">
          {milestones.length === 0 ? <p className="text-sm text-muted">No milestones.</p> : (
            <ul className="flex flex-col divide-y divide-line text-sm">
              {milestones.map((m) => (
                <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <div className="min-w-0"><p className="font-medium">{m.name}</p><p className="tabular text-xs text-muted">{fmtAED(m.amount)} + VAT</p></div>
                  {m.invoiced ? <Status value="done" /> : m.trigger === "advance" && can(user.role, "invoice.draft") ? (
                    <ActionForm action={draftAdvanceAction}>
                      <input type="hidden" name="project_id" value={p.id} /><input type="hidden" name="milestone_id" value={m.id} />
                      <Submit variant="secondary" pendingLabel="Drafting…">Invoice advance</Submit>
                    </ActionForm>
                  ) : <span className="text-xs text-muted">Not billed</span>}
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title={`Material requests (${mrs.length})`}>
          {mrs.length === 0 ? <p className="text-sm text-muted">None yet.</p> : (
            <ul className="flex flex-col gap-1 text-sm">
              {mrs.map((r) => <li key={r.id} className="flex items-center justify-between gap-2"><Link className="text-primary hover:underline" href={`/procurement/requests/${r.id}`}>{r.number}</Link><Status value={r.status} /></li>)}
            </ul>
          )}
        </Card>
        <Card title={`Purchase orders (${pos.length})`}>
          {pos.length === 0 ? <p className="text-sm text-muted">None yet.</p> : (
            <ul className="flex flex-col gap-1 text-sm">
              {pos.map((o) => <li key={o.id} className="flex items-center justify-between gap-2"><Link className="text-primary hover:underline" href={`/purchase/${o.id}`}>{o.number}</Link><span className="truncate text-xs text-muted">{o.vendor_name}</span><Status value={o.state} /></li>)}
            </ul>
          )}
        </Card>
        <Card title={`Invoices (${invoices.length})`}>
          {invoices.length === 0 ? <p className="text-sm text-muted">None yet.</p> : (
            <ul className="flex flex-col gap-1 text-sm">
              {invoices.map((i) => <li key={i.id} className="flex items-center justify-between gap-2"><Link className="text-primary hover:underline" href={`/accounting/invoices/${i.id}`}>{i.number ?? "Draft"}</Link><span className="tabular text-xs">{fmtAED(i.amount_total)}</span><Status value={i.state === "posted" ? i.payment_state : i.state} /></li>)}
            </ul>
          )}
        </Card>

        <Card title="Team">
          <ul className="flex flex-col gap-1 text-sm">
            {members.map((m) => <li key={m.id}>{m.full_name} <span className="text-xs text-muted">· {ROLE_LABEL[m.role as Role]}</span></li>)}
          </ul>
          {users.length > 0 && (
            <ActionForm action={addMemberAction} className="mt-3 flex gap-2 border-t border-line pt-3">
              <input type="hidden" name="project_id" value={p.id} />
              <Select name="user_id" aria-label="Add team member" defaultValue="" required>
                <option value="" disabled>Add someone…</option>
                {users.filter((u) => !members.some((m) => m.id === u.id)).map((u) => <option key={u.id} value={u.id}>{u.full_name}</option>)}
              </Select>
              <Submit variant="secondary">Add</Submit>
            </ActionForm>
          )}
        </Card>
        {can(user.role, "project.edit") && (
          <Card title="Phase">
            <ActionForm action={setPhaseAction} className="flex gap-2">
              <input type="hidden" name="project_id" value={p.id} />
              <Select name="phase" aria-label="Project phase" defaultValue={p.phase}>
                {["mobilising", "permits", "on_site", "handover", "defects_liability", "closed"].map((s) => <option key={s} value={s}>{s.replace(/_/g, " ")}</option>)}
              </Select>
              <Submit variant="secondary">Update</Submit>
            </ActionForm>
            <p className="mt-2 text-xs text-muted">Moving on site is blocked until required permits are approved.</p>
          </Card>
        )}
      </div>
    </>
  );
}
