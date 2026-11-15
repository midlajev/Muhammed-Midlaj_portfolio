import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/guard";
import { getInvoice } from "@/lib/data/invoicing";
import { fmtDate } from "@/lib/dates";

// Bilingual UAE tax invoice. Arabic labels are set right-to-left next to the English.
const aed = (fils: number) => (Number(fils) / 100).toLocaleString("en-AE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function Label({ en, ar }: { en: string; ar: string }) {
  return (
    <p className="flex justify-between gap-4 text-xs uppercase text-muted">
      <span>{en}</span><span dir="rtl" lang="ar" className="normal-case">{ar}</span>
    </p>
  );
}

export default async function PrintInvoice({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requirePermission("invoice.view");
  const data = await getInvoice(user, id);
  if (!data || data.inv.state !== "posted") notFound();
  const { inv, lines, company } = data;
  const productLines = lines.filter((l) => Number(l.credit) > 0 && !l.tax_base_amount);

  return (
    <>
      <header className="flex items-start justify-between gap-6 border-b border-line pb-4">
        <div>
          <p className="text-lg font-semibold">{company.name}</p>
          {company.name_ar && <p dir="rtl" lang="ar" className="text-base">{company.name_ar}</p>}
          <p className="text-xs text-muted">{company.address?.line1}, {company.address?.city}</p>
          <p className="text-xs">TRN / <span dir="rtl" lang="ar">الرقم الضريبي</span>: <span className="tabular">{company.trn}</span></p>
        </div>
        <div className="text-right">
          <p className="text-lg font-semibold">Tax Invoice</p>
          <p dir="rtl" lang="ar" className="text-base font-semibold">فاتورة ضريبية</p>
          <p className="tabular mt-1">{inv.number}</p>
        </div>
      </header>

      <section className="mt-4 grid grid-cols-2 gap-6">
        <div>
          <Label en="Bill to" ar="العميل" />
          <p className="font-medium">{inv.client_name}</p>
          {inv.client_name_ar && <p dir="rtl" lang="ar">{inv.client_name_ar}</p>}
          <p className="text-xs">TRN / <span dir="rtl" lang="ar">الرقم الضريبي</span>: {inv.client_trn ?? "—"}</p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div><Label en="Date" ar="التاريخ" /><p>{fmtDate(inv.move_date)}</p></div>
          <div><Label en="Due" ar="تاريخ الاستحقاق" /><p>{fmtDate(inv.due_date)}</p></div>
          <div className="col-span-2"><Label en="Project" ar="المشروع" /><p>{inv.project_code} · {inv.project_name}</p></div>
        </div>
      </section>

      <table className="mt-6 w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-line text-left text-xs text-muted">
            <th className="py-1">Description <span dir="rtl" lang="ar">/ الوصف</span></th>
            <th className="text-right">Taxable amount <span dir="rtl" lang="ar">/ المبلغ الخاضع للضريبة</span></th>
            <th className="text-right">VAT % </th>
            <th className="text-right">VAT <span dir="rtl" lang="ar">/ الضريبة</span></th>
            <th className="text-right">Total <span dir="rtl" lang="ar">/ المجموع</span></th>
          </tr>
        </thead>
        <tbody>
          {productLines.map((l) => {
            const vat = Math.round((Number(l.credit) * Number(l.tax_rate ?? 0)) / 100);
            return (
              <tr key={l.id} className="border-b border-line">
                <td className="py-1 pr-2">{l.label}</td>
                <td className="tabular text-right">{aed(l.credit)}</td>
                <td className="tabular text-right">{Number(l.tax_rate ?? 0)}%</td>
                <td className="tabular text-right">{aed(vat)}</td>
                <td className="tabular text-right">{aed(Number(l.credit) + vat)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <div className="ml-auto mt-4 w-72 text-sm">
        <div className="flex justify-between"><span>Total excl. VAT <span dir="rtl" lang="ar">/ الإجمالي قبل الضريبة</span></span><span className="tabular">{aed(inv.amount_untaxed)}</span></div>
        <div className="flex justify-between"><span>VAT 5% <span dir="rtl" lang="ar">/ ضريبة القيمة المضافة</span></span><span className="tabular">{aed(inv.amount_tax)}</span></div>
        <div className="mt-1 flex justify-between border-t border-line pt-1 font-semibold"><span>Total AED <span dir="rtl" lang="ar">/ الإجمالي</span></span><span className="tabular">{aed(inv.amount_total)}</span></div>
      </div>
      <p className="mt-8 text-xs text-muted">Amounts in UAE dirhams (AED).</p>
    </>
  );
}
