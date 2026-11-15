import { requirePermission } from "@/lib/guard";
import { listProducts, listVisibleProjects } from "@/lib/data/procurement";
import { ActionForm, Submit } from "@/components/action-form";
import { Card, EmptyState, Field, Input, PageHeader, Select, Textarea } from "@/components/ui";
import { createMRAction } from "../../../actions";

export const metadata = { title: "New material request" };
const ROWS = 6;

export default async function NewMR({ searchParams }: { searchParams: Promise<{ project?: string }> }) {
  const user = await requirePermission("mr.create");
  const [{ project }, projects, products] = await Promise.all([searchParams, listVisibleProjects(user), listProducts(user)]);
  if (projects.length === 0) {
    return (<><PageHeader title="New material request" crumbs={[{ href: "/procurement/requests", label: "Material requests" }]} />
      <EmptyState title="No projects to request for" body="You can only request materials for projects you're a member of. Ask the PM to add you." /></>);
  }
  return (
    <>
      <PageHeader title="New material request" crumbs={[{ href: "/procurement/requests", label: "Material requests" }]} />
      <Card className="max-w-3xl">
        <ActionForm action={createMRAction} className="flex flex-col gap-4">
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Project" htmlFor="project_id">
              <Select id="project_id" name="project_id" defaultValue={project ?? projects[0].id} required>
                {projects.map((p) => <option key={p.id} value={p.id}>{p.code} · {p.name}</option>)}
              </Select>
            </Field>
            <Field label="Needed on site by" htmlFor="needed_by"><Input id="needed_by" name="needed_by" type="date" /></Field>
          </div>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-sm font-medium text-ink-2">Items (leave unused rows empty)</legend>
            {Array.from({ length: ROWS }, (_, i) => (
              <div key={i} className="grid grid-cols-[1fr_7rem] gap-2">
                <Select name="product_id" aria-label={`Item ${i + 1}`} defaultValue="">
                  <option value="">—</option>
                  {products.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.uom})</option>)}
                </Select>
                <Input name="quantity" aria-label={`Quantity ${i + 1}`} type="number" min={0} step="any" placeholder="Qty" />
              </div>
            ))}
          </fieldset>
          <Field label="Notes for purchase" htmlFor="notes"><Textarea id="notes" name="notes" placeholder="Brand, colour, delivery instructions…" /></Field>
          <div><Submit>Create request</Submit></div>
        </ActionForm>
      </Card>
    </>
  );
}
