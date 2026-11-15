import { requirePermission } from "@/lib/guard";
import { listClients } from "@/lib/data/sales";
import { ActionForm, Submit } from "@/components/action-form";
import { Card, Field, Input, PageHeader, Select, Textarea } from "@/components/ui";
import { createLeadAction } from "../../actions";

export const metadata = { title: "New lead" };

export default async function NewLeadPage() {
  const user = await requirePermission("lead.edit");
  const clients = await listClients(user);
  return (
    <>
      <PageHeader title="New lead" crumbs={[{ href: "/leads", label: "Leads" }]} />
      <Card className="max-w-3xl">
        <ActionForm action={createLeadAction} className="grid gap-4 md:grid-cols-2">
          <Field label="Title" htmlFor="title" className="md:col-span-2" hint="For example: Villa 12 - full interior fit-out">
            <Input id="title" name="title" required minLength={3} maxLength={160} />
          </Field>
          <Field label="Existing client" htmlFor="client_id">
            <Select id="client_id" name="client_id" defaultValue="">
              <option value="">— New client —</option>
              {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </Field>
          <Field label="Or new client name" htmlFor="new_client_name" hint="Used only when no existing client is chosen.">
            <Input id="new_client_name" name="new_client_name" maxLength={160} />
          </Field>
          <Field label="Contact person" htmlFor="contact_name"><Input id="contact_name" name="contact_name" /></Field>
          <Field label="Contact phone" htmlFor="contact_phone"><Input id="contact_phone" name="contact_phone" type="tel" placeholder="+971 5x xxx xxxx" /></Field>
          <Field label="Site address" htmlFor="site_address" className="md:col-span-2"><Input id="site_address" name="site_address" /></Field>
          <Field label="Scope" htmlFor="scope" className="md:col-span-2"><Textarea id="scope" name="scope" placeholder="Ceilings, flooring, joinery, painting…" /></Field>
          <Field label="Client's budget (AED)" htmlFor="est_budget"><Input id="est_budget" name="est_budget" inputMode="decimal" /></Field>
          <Field label="Source" htmlFor="source"><Input id="source" name="source" placeholder="Referral, website, repeat client…" /></Field>
          <div className="md:col-span-2"><Submit>Create lead</Submit></div>
        </ActionForm>
      </Card>
    </>
  );
}
