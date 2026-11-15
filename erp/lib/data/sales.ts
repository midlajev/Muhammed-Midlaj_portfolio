import "server-only";
import type { SessionUser } from "../auth";
import { sql } from "../db";
import { addDays, todayDubai } from "../dates";
import { UserError } from "../guard";
import { pctOf, vatFils } from "../money";
import { audit, nextNumber } from "./common";

// ---------- Leads (S04, S05) ----------

export type LeadRow = {
  id: string; title: string; stage: string; client_name: string | null; site_address: string | null;
  est_budget: number | null; owner_name: string | null; updated_at: string;
};

export async function listLeads(user: SessionUser): Promise<LeadRow[]> {
  return sql<LeadRow[]>`
    select l.id, l.title, l.stage, p.name as client_name, l.site_address, l.est_budget, u.full_name as owner_name, l.updated_at
      from leads l left join partners p on p.id = l.client_id left join users u on u.id = l.owner_id
     where l.company_id = ${user.companyId}
     order by case l.stage when 'new' then 1 when 'site_visit' then 2 when 'estimating' then 3 when 'quoted' then 4 when 'won' then 5 else 6 end, l.updated_at desc`;
}

export async function getLead(user: SessionUser, id: string) {
  const [lead] = await sql`
    select l.*, p.name as client_name, u.full_name as owner_name
      from leads l left join partners p on p.id = l.client_id left join users u on u.id = l.owner_id
     where l.id = ${id} and l.company_id = ${user.companyId}`;
  if (!lead) return null;
  const estimates = await sql`
    select e.id, e.version, e.status, e.total_cost, e.total_sell, e.margin_pct, e.updated_at,
           q.id as quotation_id, q.number as quotation_number, q.status as quotation_status
      from estimates e left join quotations q on q.estimate_id = e.id
     where e.lead_id = ${id} order by e.version desc`;
  return { lead, estimates };
}

export async function listClients(user: SessionUser) {
  return sql<{ id: string; name: string }[]>`select id, name from partners where company_id = ${user.companyId} and is_client and active order by name`;
}

export async function createLead(user: SessionUser, d: {
  title: string; client_id?: string | null; new_client_name?: string | null; contact_name?: string | null; contact_phone?: string | null;
  site_address?: string | null; scope?: string | null; est_budget?: number | null; source?: string | null;
}): Promise<string> {
  return sql.begin(async (tx) => {
    let clientId = d.client_id || null;
    if (!clientId && d.new_client_name) {
      const [c] = await tx`insert into partners (company_id, name, is_client) values (${user.companyId}, ${d.new_client_name}, true) returning id`;
      clientId = c.id;
    }
    const [l] = await tx`
      insert into leads (company_id, client_id, title, contact_name, contact_phone, site_address, scope, est_budget, source, owner_id)
      values (${user.companyId}, ${clientId}, ${d.title}, ${d.contact_name ?? null}, ${d.contact_phone ?? null}, ${d.site_address ?? null},
              ${d.scope ?? null}, ${d.est_budget ?? null}, ${d.source ?? null}, ${user.id}) returning id`;
    await audit(tx, user, "leads", l.id, "insert");
    return l.id as string;
  });
}

export async function setLeadStage(user: SessionUser, id: string, stage: string, lostReason?: string | null) {
  if (stage === "lost" && !lostReason) throw new UserError("Say why the lead was lost. It helps pricing later.");
  const r = await sql`update leads set stage = ${stage}, lost_reason = ${stage === "lost" ? lostReason! : null}
                      where id = ${id} and company_id = ${user.companyId} returning id`;
  if (!r.length) throw new UserError("Lead not found.");
}

// ---------- Estimates / BOQ (S07) ----------

export type BoqLine = {
  id?: string; section: string; rate_item_id: string | null; description: string; uom: string; quantity: number;
  material_cost: number; labour_cost: number; subcontract_cost: number; overhead_pct: number; is_optional: boolean;
};

/** Unit cost incl. overhead, in fils. */
export const unitCost = (l: Pick<BoqLine, "material_cost" | "labour_cost" | "subcontract_cost" | "overhead_pct">) =>
  (l.material_cost + l.labour_cost + l.subcontract_cost) * (1 + l.overhead_pct / 100);
export const sellRate = (l: BoqLine, marginPct: number) => Math.round(unitCost(l) * (1 + marginPct / 100));

export function boqTotals(lines: BoqLine[], marginPct: number) {
  let cost = 0, sell = 0, optionalSell = 0;
  const heads = { material: 0, labour: 0, subcontract: 0, overhead: 0 };
  for (const l of lines) {
    const s = Math.round(l.quantity * sellRate(l, marginPct));
    if (l.is_optional) { optionalSell += s; continue; }
    const direct = l.material_cost + l.labour_cost + l.subcontract_cost;
    heads.material += Math.round(l.quantity * l.material_cost);
    heads.labour += Math.round(l.quantity * l.labour_cost);
    heads.subcontract += Math.round(l.quantity * l.subcontract_cost);
    heads.overhead += Math.round((l.quantity * direct * l.overhead_pct) / 100);
    sell += s;
  }
  cost = heads.material + heads.labour + heads.subcontract + heads.overhead;
  return { cost, sell, optionalSell, heads, marginFils: sell - cost };
}

export async function createEstimate(user: SessionUser, leadId: string): Promise<string> {
  return sql.begin(async (tx) => {
    const [lead] = await tx`select id from leads where id = ${leadId} and company_id = ${user.companyId} for update`;
    if (!lead) throw new UserError("Lead not found.");
    const [prev] = await tx`select id, version, margin_pct from estimates where lead_id = ${leadId} order by version desc limit 1`;
    const [e] = await tx`insert into estimates (company_id, lead_id, version, margin_pct, created_by)
                         values (${user.companyId}, ${leadId}, ${(prev?.version ?? 0) + 1}, ${prev?.margin_pct ?? 15}, ${user.id}) returning id`;
    if (prev) {
      await tx`insert into boq_lines (company_id, estimate_id, section, sort_order, rate_item_id, description, uom, quantity,
                                      material_cost, labour_cost, subcontract_cost, overhead_pct, sell_rate, is_optional)
               select company_id, ${e.id}, section, sort_order, rate_item_id, description, uom, quantity,
                      material_cost, labour_cost, subcontract_cost, overhead_pct, sell_rate, is_optional
                 from boq_lines where estimate_id = ${prev.id}`;
      await tx`update estimates set status = 'superseded' where id = ${prev.id} and status = 'draft'`;
      await tx`update estimates e set total_cost = p.total_cost, total_sell = p.total_sell from estimates p where e.id = ${e.id} and p.id = ${prev.id}`;
    }
    await tx`update leads set stage = 'estimating' where id = ${leadId} and stage in ('new','site_visit')`;
    return e.id as string;
  });
}

export async function getEstimate(user: SessionUser, id: string) {
  const [estimate] = await sql`
    select e.*, l.title as lead_title, l.id as lead_id, q.id as quotation_id
      from estimates e join leads l on l.id = e.lead_id left join quotations q on q.estimate_id = e.id
     where e.id = ${id} and e.company_id = ${user.companyId}`;
  if (!estimate) return null;
  const lines = await sql<(BoqLine & { id: string })[]>`
    select id, section, rate_item_id, description, uom, quantity, material_cost, labour_cost, subcontract_cost, overhead_pct, is_optional
      from boq_lines where estimate_id = ${id} order by sort_order, created_at`;
  return { estimate, lines };
}

export async function listRateItems(user: SessionUser) {
  return sql`select id, code, name, uom, category, material_rate, labour_rate, subcontract_rate, overhead_pct
               from rate_items where company_id = ${user.companyId} and active order by category, code`;
}

export async function saveEstimate(user: SessionUser, id: string, marginPct: number, lines: BoqLine[]) {
  await sql.begin(async (tx) => {
    const [e] = await tx`select status from estimates where id = ${id} and company_id = ${user.companyId} for update`;
    if (!e) throw new UserError("Estimate not found.");
    if (e.status !== "draft") throw new UserError("This estimate is locked. Create a new version to change it.");
    await tx`delete from boq_lines where estimate_id = ${id}`;
    let i = 0;
    for (const l of lines) {
      await tx`insert into boq_lines (company_id, estimate_id, section, sort_order, rate_item_id, description, uom, quantity,
                                      material_cost, labour_cost, subcontract_cost, overhead_pct, sell_rate, is_optional)
               values (${user.companyId}, ${id}, ${l.section}, ${i++}, ${l.rate_item_id || null}, ${l.description}, ${l.uom}, ${l.quantity},
                       ${l.material_cost}, ${l.labour_cost}, ${l.subcontract_cost}, ${l.overhead_pct}, ${sellRate(l, marginPct)}, ${l.is_optional})`;
    }
    const t = boqTotals(lines, marginPct);
    await tx`update estimates set margin_pct = ${marginPct}, total_cost = ${t.cost}, total_sell = ${t.sell} where id = ${id}`;
  });
}

export async function approveEstimate(user: SessionUser, id: string) {
  await sql.begin(async (tx) => {
    const [e] = await tx`select status, (select count(*)::int from boq_lines where estimate_id = ${id}) as n
                           from estimates where id = ${id} and company_id = ${user.companyId} for update`;
    if (!e) throw new UserError("Estimate not found.");
    if (e.status !== "draft") throw new UserError("Only a draft estimate can be approved.");
    if (e.n === 0) throw new UserError("Add at least one BOQ line before approving.");
    await tx`update estimates set status = 'approved' where id = ${id}`;
    await audit(tx, user, "estimates", id, "state", { status: "approved" });
  });
}

// ---------- Quotations (S09) ----------

const DEFAULT_SCHEDULE: [string, "advance" | "milestone" | "handover" | "retention_release", number][] = [
  ["Advance on signing", "advance", 30],
  ["On delivery of joinery to site", "milestone", 40],
  ["On handover", "handover", 25],
  ["Retention release after defects period", "retention_release", 5],
];

export async function createQuotation(user: SessionUser, estimateId: string): Promise<string> {
  return sql.begin(async (tx) => {
    const [e] = await tx`
      select e.id, e.status, e.total_sell, l.client_id, l.id as lead_id
        from estimates e join leads l on l.id = e.lead_id
       where e.id = ${estimateId} and e.company_id = ${user.companyId} for update of e`;
    if (!e) throw new UserError("Estimate not found.");
    if (e.status !== "approved") throw new UserError("Approve the estimate before making a quotation from it.");
    if (!e.client_id) throw new UserError("Set the client on the lead first.");
    const [existing] = await tx`select id from quotations where estimate_id = ${estimateId}`;
    if (existing) return existing.id as string;
    const [{ n: version }] = await tx`select count(*)::int + 1 as n from quotations q join estimates e on e.id = q.estimate_id where e.lead_id = ${e.lead_id}`;
    const number = await nextNumber(tx, user.companyId, "QT");
    const vat = vatFils(e.total_sell, 5);
    const [q] = await tx`
      insert into quotations (company_id, number, estimate_id, client_id, version, subtotal, vat_amount, total, valid_until, terms)
      values (${user.companyId}, ${number}, ${estimateId}, ${e.client_id}, ${version}, ${e.total_sell}, ${vat}, ${e.total_sell + vat},
              ${addDays(todayDubai(), 30)}, ${"Prices in AED, excluding 5% VAT unless shown. Valid for 30 days. Authority fees (NOC, Dubai Municipality, Civil Defence, DEWA) are not included unless listed."})
      returning id`;
    let i = 0;
    for (const [name, trigger, pct] of DEFAULT_SCHEDULE) {
      await tx`insert into payment_schedule_lines (company_id, quotation_id, sort_order, name, trigger, pct_of_contract)
               values (${user.companyId}, ${q.id}, ${i++}, ${name}, ${trigger}, ${pct})`;
    }
    await tx`update leads set stage = 'quoted' where id = ${e.lead_id} and stage <> 'won'`;
    await audit(tx, user, "quotations", q.id, "insert");
    return q.id as string;
  });
}

export async function getQuotation(user: SessionUser, id: string) {
  const [quote] = await sql`
    select q.*, p.name as client_name, p.trn as client_trn, l.title as lead_title, l.site_address, l.id as lead_id,
           pr.id as project_id, pr.code as project_code
      from quotations q join partners p on p.id = q.client_id join estimates e on e.id = q.estimate_id join leads l on l.id = e.lead_id
      left join projects pr on pr.quotation_id = q.id
     where q.id = ${id} and q.company_id = ${user.companyId}`;
  if (!quote) return null;
  const schedule = await sql`select * from payment_schedule_lines where quotation_id = ${id} order by sort_order`;
  const lines = await sql`select section, description, uom, quantity, sell_rate, is_optional
                            from boq_lines where estimate_id = ${quote.estimate_id} order by sort_order`;
  const [company] = await sql`select name, name_ar, trn, address from companies where id = ${user.companyId}`;
  return { quote, schedule, lines, company };
}

export async function markQuoteSent(user: SessionUser, id: string) {
  const r = await sql`update quotations set status = 'sent', sent_at = now()
                      where id = ${id} and company_id = ${user.companyId} and status = 'draft' returning id`;
  if (!r.length) throw new UserError("Only a draft quotation can be marked as sent.");
}

export async function markQuoteSigned(user: SessionUser, id: string, signedBy: string) {
  const r = await sql`update quotations set status = 'signed', signed_at = now(), signed_by_name = ${signedBy}
                      where id = ${id} and company_id = ${user.companyId} and status in ('draft','sent') returning id`;
  if (!r.length) throw new UserError("This quotation can't be signed in its current status.");
}

/** F02: signed quote -> project, with budget from the BOQ, milestones from the payment schedule, a site stock location and the PM as member. */
export async function createProjectFromQuote(user: SessionUser, quoteId: string, d: { name: string; start_date: string | null; end_date: string | null }): Promise<string> {
  return sql.begin(async (tx) => {
    const [q] = await tx`
      select q.*, l.site_address, l.id as lead_id, l.owner_id, e.margin_pct
        from quotations q join estimates e on e.id = q.estimate_id join leads l on l.id = e.lead_id
       where q.id = ${quoteId} and q.company_id = ${user.companyId} for update of q`;
    if (!q) throw new UserError("Quotation not found.");
    if (q.status !== "signed") throw new UserError("The client has to sign the quotation before it becomes a project.");
    const [dup] = await tx`select id from projects where quotation_id = ${quoteId}`;
    if (dup) return dup.id as string;

    const lines = await tx<BoqLine[]>`select section, rate_item_id, description, uom, quantity, material_cost, labour_cost, subcontract_cost, overhead_pct, is_optional
                                        from boq_lines where estimate_id = ${q.estimate_id}`;
    const totals = boqTotals(lines, q.margin_pct);
    const code = await nextNumber(tx, user.companyId, "PRJ");
    const pmId = q.owner_id ?? user.id;
    const [p] = await tx`
      insert into projects (company_id, code, name, client_id, quotation_id, pm_id, site_address, start_date, end_date, contract_value, retention_pct, phase)
      values (${user.companyId}, ${code}, ${d.name}, ${q.client_id}, ${quoteId}, ${pmId}, ${q.site_address}, ${d.start_date}, ${d.end_date},
              ${q.subtotal}, 5, 'mobilising') returning id`;

    for (const [head, planned] of Object.entries(totals.heads)) {
      if (planned > 0) await tx`insert into budget_lines (company_id, project_id, cost_head, planned, source) values (${user.companyId}, ${p.id}, ${head}, ${planned}, 'boq')`;
    }
    const schedule = await tx`select id, name, pct_of_contract, fixed_amount from payment_schedule_lines where quotation_id = ${quoteId} order by sort_order`;
    for (const s of schedule) {
      const amount = s.fixed_amount ?? pctOf(q.subtotal, s.pct_of_contract);
      await tx`insert into milestones (company_id, project_id, schedule_line_id, name, amount) values (${user.companyId}, ${p.id}, ${s.id}, ${s.name}, ${amount})`;
    }
    await tx`insert into locations (company_id, name, type, project_id) values (${user.companyId}, ${"Site - " + code}, 'site', ${p.id})`;
    for (const uid of new Set([pmId, user.id])) {
      await tx`insert into project_members (company_id, project_id, user_id) values (${user.companyId}, ${p.id}, ${uid}) on conflict do nothing`;
    }
    await tx`insert into document_folders (company_id, project_id, name) values (${user.companyId}, ${p.id}, ${code})`;
    await tx`update leads set stage = 'won' where id = ${q.lead_id}`;
    await audit(tx, user, "projects", p.id, "insert", { from_quotation: quoteId });
    return p.id as string;
  });
}
