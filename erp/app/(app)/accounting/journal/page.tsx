import { requirePermission } from "@/lib/guard";
import { listJournal } from "@/lib/data/invoicing";
import { fmtAED } from "@/lib/money";
import { fmtDate } from "@/lib/dates";
import { Card, EmptyState, PageHeader, Table, Td, Th } from "@/components/ui";

export const metadata = { title: "Journal entries" };

const TYPE: Record<string, string> = { out_invoice: "Client invoice", out_refund: "Credit note", in_invoice: "Vendor bill", in_refund: "Vendor refund", entry: "Journal entry" };

export default async function JournalPage() {
  const user = await requirePermission("invoice.view");
  const moves = await listJournal(user);
  return (
    <>
      <PageHeader title="Journal entries" subtitle="Every posted entry, newest first. Each one balances." />
      {moves.length === 0 ? <EmptyState title="Nothing posted yet" body="Posting an invoice or receiving goods writes an entry here." /> : (
        <div className="flex flex-col gap-3">
          {moves.map((m) => (
            <Card key={m.id} title={<span className="flex flex-wrap gap-x-3"><span className="tabular">{m.number}</span><span className="font-normal text-muted">{TYPE[m.type]} · {m.journal_code} · {fmtDate(m.move_date)}{m.partner_name ? ` · ${m.partner_name}` : ""}{m.project_code ? ` · ${m.project_code}` : ""}</span></span>}>
              <Table caption={`Entry ${m.number}`} head={<tr><Th>Account</Th><Th>Label</Th><Th className="text-right">Debit</Th><Th className="text-right">Credit</Th></tr>}>
                {m.lines.map((l, i) => (
                  <tr key={i}><Td><span className="tabular">{l.code}</span> {l.name}</Td><Td className="max-w-80 truncate text-muted">{l.label}</Td>
                    <Td className="tabular text-right">{Number(l.debit) ? fmtAED(l.debit) : ""}</Td><Td className="tabular text-right">{Number(l.credit) ? fmtAED(l.credit) : ""}</Td></tr>
                ))}
              </Table>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
