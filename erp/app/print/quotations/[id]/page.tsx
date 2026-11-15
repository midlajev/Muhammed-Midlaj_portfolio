import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/guard";
import { getQuotation } from "@/lib/data/sales";
import { fmtAED, pctOf } from "@/lib/money";
import { fmtDate } from "@/lib/dates";

export default async function PrintQuotation({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requirePermission("lead.view");
  const data = await getQuotation(user, id);
  if (!data) notFound();
  const { quote: q, schedule, lines, company } = data;
  const sections = [...new Set(lines.map((l) => l.section))];
  return (
    <>
      <header className="flex items-start justify-between gap-6 border-b border-line pb-4">
        <div>
          <p className="text-lg font-semibold">{company.name}</p>
          <p className="text-xs text-muted">{company.address?.line1}, {company.address?.city} · TRN {company.trn}</p>
        </div>
        <div className="text-right">
          <p className="text-lg font-semibold">Quotation</p>
          <p className="tabular">{q.number}</p>
          <p className="text-xs text-muted">Date {fmtDate(q.created_at)} · valid until {fmtDate(q.valid_until)}</p>
        </div>
      </header>
      <section className="mt-4 grid grid-cols-2 gap-4">
        <div><p className="text-xs uppercase text-muted">For</p><p className="font-medium">{q.client_name}</p>{q.client_trn && <p className="text-xs">TRN {q.client_trn}</p>}</div>
        <div><p className="text-xs uppercase text-muted">Project</p><p className="font-medium">{q.lead_title}</p><p className="text-xs">{q.site_address}</p></div>
      </section>
      <table className="mt-6 w-full border-collapse text-sm">
        <thead><tr className="border-b border-line text-left text-xs uppercase text-muted"><th className="py-1">Description</th><th>Unit</th><th className="text-right">Qty</th><th className="text-right">Rate</th><th className="text-right">Amount (AED)</th></tr></thead>
        <tbody>
          {sections.map((s) => [
            <tr key={`s-${s}`}><td colSpan={5} className="pt-3 font-semibold">{s}</td></tr>,
            ...lines.filter((l) => l.section === s).map((l, i) => (
              <tr key={`${s}-${i}`} className="border-b border-line">
                <td className="py-1 pr-2">{l.description}{l.is_optional && " (optional)"}</td><td>{l.uom}</td>
                <td className="tabular text-right">{Number(l.quantity)}</td><td className="tabular text-right">{(l.sell_rate / 100).toFixed(2)}</td>
                <td className="tabular text-right">{l.is_optional ? "—" : (Math.round(l.quantity * l.sell_rate) / 100).toFixed(2)}</td>
              </tr>
            )),
          ])}
        </tbody>
        <tfoot className="font-semibold">
          <tr><td colSpan={4} className="pt-3 text-right">Subtotal</td><td className="tabular pt-3 text-right">{fmtAED(q.subtotal)}</td></tr>
          <tr><td colSpan={4} className="text-right">VAT 5%</td><td className="tabular text-right">{fmtAED(q.vat_amount)}</td></tr>
          <tr><td colSpan={4} className="text-right">Total</td><td className="tabular text-right">{fmtAED(q.total)}</td></tr>
        </tfoot>
      </table>
      <h2 className="mt-6 font-semibold">Payment schedule</h2>
      <ul className="mt-1 list-disc pl-5">
        {schedule.map((s) => <li key={s.id}>{s.name}: {Number(s.pct_of_contract)}% ({fmtAED(s.fixed_amount ?? pctOf(q.subtotal, s.pct_of_contract))} + VAT)</li>)}
      </ul>
      <p className="mt-4 text-xs text-muted">{q.terms}</p>
      <div className="mt-10 grid grid-cols-2 gap-8 text-xs">
        <div className="border-t border-line pt-2">For {company.name}</div>
        <div className="border-t border-line pt-2">Accepted for the client: name, signature and date</div>
      </div>
    </>
  );
}
