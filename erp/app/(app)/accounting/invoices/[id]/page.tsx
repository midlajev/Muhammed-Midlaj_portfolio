import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/guard";
import { can } from "@/lib/permissions";
import { getInvoice } from "@/lib/data/invoicing";
import { fmtAED } from "@/lib/money";
import { fmtDate } from "@/lib/dates";
import { ActionForm, Submit } from "@/components/action-form";
import { Alert, ButtonLink, Card, PageHeader, Status, Table, Td, Th } from "@/components/ui";
import { invoiceAction } from "../../../actions";

import { Flash } from "@/components/flash";

export default async function InvoicePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ done?: string }> }) {
  const [{ id }, { done }] = await Promise.all([params, searchParams]);
  const user = await requirePermission("invoice.view");
  const data = await getInvoice(user, id);
  if (!data) notFound();
  const { inv, lines } = data;
  const draft = inv.state === "draft";
  const productLines = lines.filter((l) => Number(l.credit) > 0 && !l.tax_base_amount);

  return (
    <>
      <PageHeader
        title={inv.number ? `Tax invoice ${inv.number}` : "Draft invoice"}
        subtitle={<span className="inline-flex flex-wrap items-center gap-2"><Status value={draft ? "draft" : inv.payment_state} /> {inv.client_name}
          {inv.project_id && <>· <Link className="text-primary hover:underline" href={`/projects/${inv.project_id}`}>{inv.project_code}</Link></>} · <span className="capitalize">{inv.invoice_kind}</span></span>}
        crumbs={[{ href: "/accounting/invoices", label: "Client invoices" }]}
        actions={<>
          {!draft && <ButtonLink href={`/print/invoices/${inv.id}`} target="_blank">Print / PDF</ButtonLink>}
          {draft && can(user.role, "invoice.draft") && (
            <ActionForm action={invoiceAction}><input type="hidden" name="id" value={inv.id} /><input type="hidden" name="intent" value="delete" /><Submit variant="secondary" confirm="Delete this draft invoice?">Delete draft</Submit></ActionForm>
          )}
          {draft && can(user.role, "invoice.post") && (
            <ActionForm action={invoiceAction}><input type="hidden" name="id" value={inv.id} /><input type="hidden" name="intent" value="post" /><Submit confirm="Post this invoice? Its number becomes final and it can only be reversed with a credit note.">Post invoice</Submit></ActionForm>
          )}
        </>}
      />
      <Flash code={done} />
      {draft && !can(user.role, "invoice.post") && <div className="mb-4"><Alert tone="info">Accounts will check and post this draft.</Alert></div>}

      <div className="grid gap-4 xl:grid-cols-3">
        <Card title="Invoice" className="xl:col-span-2">
          <Table caption="Invoice lines" head={<tr><Th>Description</Th><Th>VAT</Th><Th className="text-right">Amount</Th></tr>}
            foot={<>
              <tr><Td colSpan={2} className="text-right">Subtotal</Td><Td className="tabular text-right">{fmtAED(inv.amount_untaxed)}</Td></tr>
              <tr><Td colSpan={2} className="text-right">VAT 5%</Td><Td className="tabular text-right">{fmtAED(inv.amount_tax)}</Td></tr>
              <tr><Td colSpan={2} className="text-right">Total</Td><Td className="tabular text-right">{fmtAED(inv.amount_total)}</Td></tr>
            </>}>
            {productLines.map((l) => <tr key={l.id}><Td className="max-w-md">{l.label}</Td><Td>{l.tax_name ?? "—"}</Td><Td className="tabular text-right">{fmtAED(l.credit)}</Td></tr>)}
          </Table>
          <dl className="mt-4 grid grid-cols-2 gap-2 text-sm md:grid-cols-4">
            <div><dt className="text-muted">Date</dt><dd>{fmtDate(inv.move_date)}</dd></div>
            <div><dt className="text-muted">Due</dt><dd>{fmtDate(inv.due_date)}</dd></div>
            <div><dt className="text-muted">Client TRN</dt><dd>{inv.client_trn ?? "—"}</dd></div>
            <div><dt className="text-muted">E-invoice</dt><dd>{draft ? "Sent after posting" : inv.einvoice_provider === "not_configured" ? "Queued: no provider set up yet" : inv.einvoice_status}</dd></div>
          </dl>
        </Card>
        {!draft && (
          <Card title="Journal entry">
            <Table caption="Journal entry" head={<tr><Th>Account</Th><Th className="text-right">Debit</Th><Th className="text-right">Credit</Th></tr>}>
              {lines.map((l) => (
                <tr key={l.id}><Td><span className="tabular">{l.account_code}</span> {l.account_name}</Td>
                  <Td className="tabular text-right">{Number(l.debit) ? fmtAED(l.debit) : ""}</Td>
                  <Td className="tabular text-right">{Number(l.credit) ? fmtAED(l.credit) : ""}</Td></tr>
              ))}
            </Table>
          </Card>
        )}
      </div>
    </>
  );
}
