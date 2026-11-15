import Link from "next/link";
import { requirePermission } from "@/lib/guard";
import { isProjectScoped } from "@/lib/permissions";
import { listProjects } from "@/lib/data/projects";
import { fmtAED } from "@/lib/money";
import { Card, EmptyState, PageHeader, Progress, Status, Table, Td, Th } from "@/components/ui";

export const metadata = { title: "Projects" };

export default async function ProjectsPage() {
  const user = await requirePermission("project.view");
  const rows = await listProjects(user);
  return (
    <>
      <PageHeader title="Projects" subtitle={isProjectScoped(user.role) ? "Projects you're a member of." : "All projects."} />
      {rows.length === 0 ? (
        <EmptyState title="No projects yet" body="A project is created from a signed quotation, with its budget taken from the BOQ." />
      ) : (
        <Card>
          <Table caption="Projects" head={<tr><Th>Project</Th><Th>Client</Th><Th>Phase</Th><Th>Health</Th><Th className="text-right">Contract</Th><Th className="min-w-40">Cost vs budget</Th><Th className="text-right">Billed</Th></tr>}>
            {rows.map((p) => {
              const spent = p.actual_cost + p.committed;
              return (
                <tr key={p.id}>
                  <Td className="max-w-80"><Link className="font-medium text-primary hover:underline" href={`/projects/${p.id}`}>{p.code}</Link>
                    <p className="truncate text-xs text-muted">{p.name}</p></Td>
                  <Td>{p.client_name}</Td>
                  <Td><Status value={p.phase} /></Td>
                  <Td><Status value={p.health} /></Td>
                  <Td className="tabular text-right">{fmtAED(p.contract_value)}</Td>
                  <Td><Progress value={spent} max={p.budget} /><p className="tabular mt-1 text-xs text-muted">{fmtAED(spent)} of {fmtAED(p.budget)}</p></Td>
                  <Td className="tabular text-right">{fmtAED(p.billed)}</Td>
                </tr>
              );
            })}
          </Table>
        </Card>
      )}
    </>
  );
}
