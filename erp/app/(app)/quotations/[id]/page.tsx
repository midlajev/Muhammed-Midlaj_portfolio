import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/guard";
import { can } from "@/lib/permissions";
import { getQuotation } from "@/lib/data/sales";
import { fmtAED, pctOf } from "@/lib/money";
import { fmtDate } from "@/lib/dates";
import { ActionForm, Submit } from "@/components/action-form";
import { ButtonLink, Card, Field, Input, PageHeader, Status, Table, Td, Th } from "@/components/ui";
import { createProjectAction, quoteStatusAction } from "../../actions";

import { Flash } from "@/components/flash";

export default async function QuotationPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ done?: string }> }) {
  const [{ id }, { done }] = await Promise.all([params, searchParams]);
  const user = await requirePermission("lead.view");
  const data = await getQuotation(user, id);
  if (!data) notFound();
  const { quote: q, schedule, lines } = data;
  const sections = [...new Set(lines.map((l) => l.section))];

  return (
    <>
      <PageHeader
        title={`Quotation ${q.number}`}
        subtitle={<span className="inline-flex flex-wrap items-center gap-2"><Status value={q.status} /> {q.client_name} · valid until {fmtDate(q.valid_until)}</span>}
        crumbs={[{ href: "/leads", label: "Leads" }, { href: `/leads/${q.lead_id}`, label: q.lead_title }]}
        actions={<>
          <ButtonLink href={`/print/quotations/${q.id}`} target="_blank">Print / PDF</ButtonLink>
          {q.project_id && <ButtonLink variant="primary" href={`/projects/${q.project_id}`}>Open project {q.project_code}</ButtonLink>}
        </>}
      />
      <Flash code={done} />
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="flex flex-col gap-4 lg:col-span-2">
          <Card title="Scope and price">
            <Table caption="Quotation lines" head={<tr><Th>Description</Th><Th>Unit</Th><Th className="text-right">Qty</Th><Th className="text-right">Rate</Th><Th className="text-right">Amount</Th></tr>}
              foot={<>
                <tr><Td colSpan={4} className="text-right">Subtotal</Td><Td className="tabular text-right">{fmtAED(q.subtotal)}</Td></tr>
                <tr><Td colSpan={4} className="text-right">VAT 5%</Td><Td className="tabular text-right">{fmtAED(q.vat_amount)}</Td></tr>
                <tr><Td colSpan={4} className="text-right">Total</Td><Td className="tabular text-right">{fmtAED(q.total)}</Td></tr>
              </>}>
              {sections.map((s) => [
                <tr key={`s-${s}`} className="bg-surface-2"><Td colSpan={5} className="font-semibold">{s}</Td></tr>,
                ...lines.filter((l) => l.section === s).map((l, i) => (
                  <tr key={`${s}-${i}`}>
                    <Td className="max-w-96">{l.description}{l.is_optional && <span className="ml-2 text-xs text-muted">(optional, not in total)</span>}</Td>
                    <Td>{l.uom}</Td>
                    <Td className="tabular text-right">{Number(l.quantity)}</Td>
                    <Td className="tabular text-right">{fmtAED(l.sell_rate)}</Td>
                    <Td className="tabular text-right">{fmtAED(Math.round(l.quantity * l.sell_rate))}</Td>
                  </tr>
                )),
              ])}
            </Table>
          </Card>
          <Card title="Payment schedule">
            <Table caption="Payment schedule" head={<tr><Th>Stage</Th><Th className="text-right">%</Th><Th className="text-right">Amount excl. VAT</Th></tr>}>
              {schedule.map((s) => (
                <tr key={s.id}><Td>{s.name}</Td><Td className="tabular text-right">{Number(s.pct_of_contract)}%</Td>
                  <Td className="tabular text-right">{fmtAED(s.fixed_amount ?? pctOf(q.subtotal, s.pct_of_contract))}</Td></tr>
              ))}
            </Table>
            <p className="mt-3 text-xs text-muted">{q.terms}</p>
          </Card>
        </div>

        <div className="flex flex-col gap-4">
          {q.status === "draft" && can(user.role, "quote.edit") && (
            <Card title="Send to client">
              <p className="mb-3 text-sm text-muted">Print it to PDF and send it, then mark it as sent. Emailing from here comes later.</p>
              <ActionForm action={quoteStatusAction}>
                <input type="hidden" name="id" value={q.id} /><input type="hidden" name="intent" value="sent" />
                <Submit variant="secondary">Mark as sent</Submit>
              </ActionForm>
            </Card>
          )}
          {["draft", "sent"].includes(q.status) && can(user.role, "quote.sign") && (
            <Card title="Client signed">
              <ActionForm action={quoteStatusAction} className="flex flex-col gap-3">
                <input type="hidden" name="id" value={q.id} /><input type="hidden" name="intent" value="signed" />
                <Field label="Signed by (client's name)" htmlFor="signed_by"><Input id="signed_by" name="signed_by" required /></Field>
                <div><Submit>Record signature</Submit></div>
              </ActionForm>
            </Card>
          )}
          {q.status === "signed" && (
            <Card title="Signed">
              <p className="text-sm">Signed by <strong>{q.signed_by_name}</strong> on {fmtDate(q.signed_at)}.</p>
              {!q.project_id && can(user.role, "project.create") && (
                <ActionForm action={createProjectAction} className="mt-4 flex flex-col gap-3 border-t border-line pt-4">
                  <input type="hidden" name="quotation_id" value={q.id} />
                  <Field label="Project name" htmlFor="name"><Input id="name" name="name" defaultValue={q.lead_title} required /></Field>
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Start" htmlFor="start_date"><Input id="start_date" name="start_date" type="date" /></Field>
                    <Field label="Finish" htmlFor="end_date"><Input id="end_date" name="end_date" type="date" /></Field>
                  </div>
                  <p className="text-xs text-muted">Creates the project with its budget from the BOQ, milestones from the payment schedule and a site stock location.</p>
                  <div><Submit pendingLabel="Creating project…">Create project</Submit></div>
                </ActionForm>
              )}
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
