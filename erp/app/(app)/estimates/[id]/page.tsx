import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/guard";
import { can } from "@/lib/permissions";
import { getEstimate, listRateItems } from "@/lib/data/sales";
import { ActionForm, Submit } from "@/components/action-form";
import { ButtonLink, PageHeader, Status } from "@/components/ui";
import { createQuotationAction, saveEstimateAction } from "../../actions";
import { BoqEditor } from "./boq-editor";

export default async function EstimatePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requirePermission("lead.view");
  const [data, rateItems] = await Promise.all([getEstimate(user, id), listRateItems(user)]);
  if (!data) notFound();
  const { estimate: e, lines } = data;
  const locked = e.status !== "draft" || !can(user.role, "estimate.edit");

  const actions = e.quotation_id ? (
    <ButtonLink href={`/quotations/${e.quotation_id}`} variant="primary">Open quotation</ButtonLink>
  ) : e.status === "approved" && can(user.role, "quote.edit") ? (
    <ActionForm action={createQuotationAction}>
      <input type="hidden" name="estimate_id" value={e.id} />
      <Submit pendingLabel="Creating…">Create quotation</Submit>
    </ActionForm>
  ) : null;

  return (
    <>
      <PageHeader
        title={`BOQ estimate v${e.version}`}
        subtitle={<span className="inline-flex items-center gap-2"><Status value={e.status} /> {e.lead_title}</span>}
        crumbs={[{ href: "/leads", label: "Leads" }, { href: `/leads/${e.lead_id}`, label: e.lead_title }]}
        actions={actions}
      />
      <BoqEditor
        id={e.id}
        initial={lines.map(({ id: _id, ...l }) => l)}
        margin={Number(e.margin_pct)}
        rateItems={rateItems as never}
        locked={locked}
        canApprove={can(user.role, "estimate.approve")}
        action={saveEstimateAction}
      />
    </>
  );
}
