"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { authorize, run, UserError, type ActionResult } from "@/lib/guard";
import { toFils } from "@/lib/money";
import * as sales from "@/lib/data/sales";
import * as projects from "@/lib/data/projects";
import * as proc from "@/lib/data/procurement";
import * as inv from "@/lib/data/invoicing";

const opt = z.string().trim().transform((v) => (v === "" ? null : v)).nullable().optional();
const uuid = z.string().uuid();
const amountAED = z.string().trim().transform((v, ctx) => {
  if (v === "") return null;
  const n = Number(v.replace(/,/g, ""));
  if (!Number.isFinite(n) || n < 0) { ctx.addIssue({ code: "custom", message: "Enter an amount in AED" }); return z.NEVER; }
  return toFils(n);
}).nullable().optional();

const f = (form: FormData) => Object.fromEntries(form) as Record<string, string>;

// ---------- Leads ----------

const LeadInput = z.object({
  title: z.string().trim().min(3, "Give the lead a short title").max(160),
  client_id: opt, new_client_name: opt, contact_name: opt, contact_phone: opt, site_address: opt, scope: opt, source: opt,
  est_budget: amountAED,
});

export async function createLeadAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  let id = "";
  const res = await run(async () => {
    const user = await requireUser();
    authorize(user, "lead.edit");
    const d = LeadInput.parse(f(form));
    if (!d.client_id && !d.new_client_name) throw new UserError("Choose a client, or type a new client's name.");
    id = await sales.createLead(user, d);
  });
  if (res?.error) return res;
  redirect(`/leads/${id}`);
}

export async function setLeadStageAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  return run(async () => {
    const user = await requireUser();
    authorize(user, "lead.edit");
    const d = z.object({ id: uuid, stage: z.enum(["new", "site_visit", "estimating", "quoted", "won", "lost"]), lost_reason: opt }).parse(f(form));
    await sales.setLeadStage(user, d.id, d.stage, d.lost_reason);
    revalidatePath(`/leads/${d.id}`);
    return { ok: "Stage updated." };
  });
}

// ---------- Estimates ----------

export async function createEstimateAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  let id = "";
  const res = await run(async () => {
    const user = await requireUser();
    authorize(user, "estimate.edit");
    id = await sales.createEstimate(user, uuid.parse(form.get("lead_id")));
  });
  if (res?.error) return res;
  redirect(`/estimates/${id}`);
}

const BoqLineInput = z.object({
  section: z.string().trim().min(1, "Every line needs a section").max(80),
  rate_item_id: z.string().uuid().nullable(),
  description: z.string().trim().min(1, "Every line needs a description").max(300),
  uom: z.string().trim().min(1).max(12),
  quantity: z.number().min(0).max(1e7),
  material_cost: z.number().int().min(0),
  labour_cost: z.number().int().min(0),
  subcontract_cost: z.number().int().min(0),
  overhead_pct: z.number().min(0).max(100),
  is_optional: z.boolean(),
});

export async function saveEstimateAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  return run(async () => {
    const user = await requireUser();
    authorize(user, "estimate.edit");
    const id = uuid.parse(form.get("id"));
    const margin = z.coerce.number().min(-50).max(100).parse(form.get("margin_pct"));
    const lines = z.array(BoqLineInput).max(2000).parse(JSON.parse(String(form.get("lines") ?? "[]")));
    await sales.saveEstimate(user, id, margin, lines);
    if (form.get("intent") === "approve") {
      authorize(user, "estimate.approve");
      await sales.approveEstimate(user, id);
    }
    revalidatePath(`/estimates/${id}`);
    return { ok: form.get("intent") === "approve" ? "Saved and approved. You can now make a quotation." : "Saved." };
  });
}

// ---------- Quotations ----------

export async function createQuotationAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  let id = "";
  const res = await run(async () => {
    const user = await requireUser();
    authorize(user, "quote.edit");
    id = await sales.createQuotation(user, uuid.parse(form.get("estimate_id")));
  });
  if (res?.error) return res;
  redirect(`/quotations/${id}`);
}

export async function quoteStatusAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  return run(async () => {
    const user = await requireUser();
    const d = z.object({ id: uuid, intent: z.enum(["sent", "signed"]), signed_by: opt }).parse(f(form));
    if (d.intent === "sent") {
      authorize(user, "quote.edit");
      await sales.markQuoteSent(user, d.id);
    } else {
      authorize(user, "quote.sign");
      if (!d.signed_by) throw new UserError("Enter the name of the person who signed for the client.");
      await sales.markQuoteSigned(user, d.id, d.signed_by);
    }
    redirect(`/quotations/${d.id}?done=${d.intent === "sent" ? "quote_sent" : "quote_signed"}`);
  });
}

export async function createProjectAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  let id = "";
  const res = await run(async () => {
    const user = await requireUser();
    authorize(user, "project.create");
    const d = z.object({
      quotation_id: uuid, name: z.string().trim().min(3, "Give the project a name").max(160),
      start_date: opt, end_date: opt,
    }).parse(f(form));
    if (d.start_date && d.end_date && d.end_date < d.start_date) throw new UserError("The end date is before the start date.");
    id = await sales.createProjectFromQuote(user, d.quotation_id, { name: d.name, start_date: d.start_date ?? null, end_date: d.end_date ?? null });
  });
  if (res?.error) return res;
  redirect(`/projects/${id}`);
}

// ---------- Projects ----------

export async function addMemberAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  return run(async () => {
    const user = await requireUser();
    authorize(user, "project.edit");
    const d = z.object({ project_id: uuid, user_id: uuid }).parse(f(form));
    await projects.addProjectMember(user, d.project_id, d.user_id);
    revalidatePath(`/projects/${d.project_id}`);
    return { ok: "Added to the project." };
  });
}

export async function setPhaseAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  return run(async () => {
    const user = await requireUser();
    authorize(user, "project.edit");
    const d = z.object({ project_id: uuid, phase: z.enum(["mobilising", "permits", "on_site", "handover", "defects_liability", "closed"]) }).parse(f(form));
    await projects.setProjectPhase(user, d.project_id, d.phase);
    revalidatePath(`/projects/${d.project_id}`);
    return { ok: "Phase updated." };
  });
}

// ---------- Material requests ----------

export async function createMRAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  let id = "";
  const res = await run(async () => {
    const user = await requireUser();
    authorize(user, "mr.create");
    const d = z.object({ project_id: uuid, needed_by: opt, notes: opt }).parse(f(form));
    const products = form.getAll("product_id").map(String);
    const qtys = form.getAll("quantity").map(String);
    const lines = products
      .map((p, i) => ({ product_id: p, q: qtys[i]?.trim() ?? "" }))
      .filter((l) => l.product_id && l.q !== "")
      .map((l) => ({ product_id: uuid.parse(l.product_id), quantity: z.coerce.number().positive("Quantities must be more than zero").parse(l.q) }));
    id = await proc.createMaterialRequest(user, { ...d, needed_by: d.needed_by ?? null, notes: d.notes ?? null, lines });
  });
  if (res?.error) return res;
  redirect(`/procurement/requests/${id}`);
}

export async function mrStatusAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  return run(async () => {
    const user = await requireUser();
    const d = z.object({ id: uuid, intent: z.enum(["submit", "approve", "reject", "cancel"]) }).parse(f(form));
    const t = {
      submit: { perm: "mr.create", from: ["draft"], to: "submitted" },
      approve: { perm: "mr.approve", from: ["submitted"], to: "approved" },
      reject: { perm: "mr.approve", from: ["submitted"], to: "rejected" },
      cancel: { perm: "mr.create", from: ["draft", "submitted"], to: "cancelled" },
    }[d.intent];
    authorize(user, t.perm as never);
    await proc.setMaterialRequestStatus(user, d.id, t.from, t.to);
    redirect(`/procurement/requests/${d.id}?done=mr_${d.intent}`);
  });
}

export async function createPOAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  let id = "";
  const res = await run(async () => {
    const user = await requireUser();
    authorize(user, "po.edit");
    const mrId = uuid.parse(form.get("mr_id"));
    const vendorId = z.string().uuid("Choose a vendor").parse(form.get("vendor_id"));
    const prices: Record<string, number> = {};
    for (const [k, v] of form.entries()) {
      if (!k.startsWith("price:")) continue;
      const n = Number(String(v).replace(/,/g, ""));
      if (!Number.isFinite(n) || n < 0) throw new UserError("Unit prices must be zero or more.");
      prices[k.slice(6)] = toFils(n);
    }
    id = await proc.createPurchaseOrderFromMR(user, mrId, vendorId, prices);
  });
  if (res?.error) return res;
  redirect(`/purchase/${id}`);
}

export async function poStatusAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  return run(async () => {
    const user = await requireUser();
    const d = z.object({ id: uuid, intent: z.enum(["confirm", "cancel"]) }).parse(f(form));
    if (d.intent === "confirm") { authorize(user, "po.confirm"); await proc.confirmPurchaseOrder(user, d.id); }
    else { authorize(user, "po.edit"); await proc.cancelPurchaseOrder(user, d.id); }
    redirect(`/purchase/${d.id}?done=po_${d.intent}`);
  });
}

export async function receiveAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  let poId = "";
  const res = await run(async () => {
    const user = await requireUser();
    authorize(user, "stock.receive");
    poId = uuid.parse(form.get("po_id"));
    const qtys: Record<string, number> = {};
    for (const [k, v] of form.entries()) {
      if (!k.startsWith("qty:") || String(v).trim() === "") continue;
      const n = Number(v);
      if (!Number.isFinite(n) || n < 0) throw new UserError("Quantities must be zero or more.");
      qtys[k.slice(4)] = n;
    }
    await proc.receivePurchaseOrder(user, poId, qtys);
  });
  if (res?.error) return res;
  redirect(`/purchase/${poId}?done=received`);
}

// ---------- Invoices ----------

export async function draftAdvanceAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  let id = "";
  const res = await run(async () => {
    const user = await requireUser();
    authorize(user, "invoice.draft");
    const d = z.object({ project_id: uuid, milestone_id: uuid }).parse(f(form));
    id = await inv.draftAdvanceInvoice(user, d.project_id, d.milestone_id);
  });
  if (res?.error) return res;
  redirect(`/accounting/invoices/${id}`);
}

export async function invoiceAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  let deleted = false;
  const res = await run(async () => {
    const user = await requireUser();
    const d = z.object({ id: uuid, intent: z.enum(["post", "delete"]) }).parse(f(form));
    if (d.intent === "post") {
      authorize(user, "invoice.post");
      await inv.postInvoice(user, d.id);
      redirect(`/accounting/invoices/${d.id}?done=inv_post`);
    }
    authorize(user, "invoice.draft");
    await inv.deleteDraftInvoice(user, d.id);
    deleted = true;
  });
  if (deleted) redirect("/accounting/invoices");
  return res;
}
