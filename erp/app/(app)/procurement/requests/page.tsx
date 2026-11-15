import Link from "next/link";
import { requirePermission } from "@/lib/guard";
import { can } from "@/lib/permissions";
import { listMaterialRequests } from "@/lib/data/procurement";
import { fmtDate } from "@/lib/dates";
import { ButtonLink, Card, EmptyState, PageHeader, Status, Table, Td, Th } from "@/components/ui";

export const metadata = { title: "Material requests" };

export default async function MRList() {
  const user = await requirePermission("project.view");
  const rows = await listMaterialRequests(user);
  const action = can(user.role, "mr.create") ? <ButtonLink variant="primary" href="/procurement/requests/new">New request</ButtonLink> : null;
  return (
    <>
      <PageHeader title="Material requests" subtitle="What sites need, from request to order." actions={action} />
      {rows.length === 0 ? <EmptyState title="No material requests" body="Site teams raise a request; the PM approves it; purchase orders it." action={action} /> : (
        <Card>
          <Table caption="Material requests" head={<tr><Th>Number</Th><Th>Project</Th><Th>Status</Th><Th>Items</Th><Th>Needed by</Th><Th>Requested by</Th></tr>}>
            {rows.map((r) => (
              <tr key={r.id}>
                <Td><Link className="font-medium text-primary hover:underline" href={`/procurement/requests/${r.id}`}>{r.number}</Link></Td>
                <Td className="max-w-72"><span className="font-medium">{r.project_code}</span> <span className="text-muted">{r.project_name}</span></Td>
                <Td><Status value={r.status} /></Td>
                <Td className="tabular">{r.line_count}</Td>
                <Td>{fmtDate(r.needed_by)}</Td>
                <Td>{r.requested_by_name ?? "—"}</Td>
              </tr>
            ))}
          </Table>
        </Card>
      )}
    </>
  );
}
