import Link from "next/link";
import { requirePermission } from "@/lib/guard";
import { can } from "@/lib/permissions";
import { listLeads } from "@/lib/data/sales";
import { fmtAED } from "@/lib/money";
import { fmtDate } from "@/lib/dates";
import { ButtonLink, Card, EmptyState, PageHeader, Status, Table, Td, Th } from "@/components/ui";

export const metadata = { title: "Leads" };

export default async function LeadsPage() {
  const user = await requirePermission("lead.view");
  const leads = await listLeads(user);
  const action = can(user.role, "lead.edit") ? <ButtonLink href="/leads/new" variant="primary">New lead</ButtonLink> : null;
  return (
    <>
      <PageHeader title="Leads" subtitle="Enquiries from first call to signed quote." actions={action} />
      {leads.length === 0 ? (
        <EmptyState title="No leads yet" body="Add an enquiry when a client calls or emails. Estimates and quotations hang off the lead." action={action} />
      ) : (
        <Card>
          <Table caption="Leads" head={<tr><Th>Lead</Th><Th>Client</Th><Th>Stage</Th><Th className="text-right">Budget</Th><Th>Owner</Th><Th>Updated</Th></tr>}>
            {leads.map((l) => (
              <tr key={l.id}>
                <Td className="max-w-80"><Link className="font-medium text-primary hover:underline" href={`/leads/${l.id}`}>{l.title}</Link>
                  {l.site_address && <p className="truncate text-xs text-muted">{l.site_address}</p>}</Td>
                <Td>{l.client_name ?? "—"}</Td>
                <Td><Status value={l.stage} /></Td>
                <Td className="tabular text-right">{l.est_budget ? fmtAED(l.est_budget) : "—"}</Td>
                <Td>{l.owner_name ?? "—"}</Td>
                <Td>{fmtDate(l.updated_at)}</Td>
              </tr>
            ))}
          </Table>
        </Card>
      )}
    </>
  );
}
