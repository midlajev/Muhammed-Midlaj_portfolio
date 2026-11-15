import "server-only";
import type { SessionUser } from "../auth";
import { sql } from "../db";
import { UserError } from "../guard";
import { assertProject, projectScope } from "./common";

export type ProjectRow = {
  id: string; code: string; name: string; client_name: string; pm_name: string | null; phase: string; health: string;
  contract_value: number; actual_cost: number; committed: number; budget: number; billed: number;
};

export async function listProjects(user: SessionUser): Promise<ProjectRow[]> {
  return sql<ProjectRow[]>`
    select p.id, p.code, p.name, c.name as client_name, u.full_name as pm_name, p.phase, p.health, p.contract_value,
           coalesce((select sum(amount) from analytic_lines a where a.project_id = p.id and a.kind = 'cost'), 0)::bigint as actual_cost,
           coalesce((select sum(committed) from project_committed pc where pc.project_id = p.id), 0)::bigint as committed,
           coalesce((select sum(planned) from budget_lines b where b.project_id = p.id), 0)::bigint as budget,
           coalesce((select sum(amount_untaxed) from moves m where m.project_id = p.id and m.type = 'out_invoice' and m.state = 'posted'), 0)::bigint as billed
      from projects p join partners c on c.id = p.client_id left join users u on u.id = p.pm_id
     where p.company_id = ${user.companyId} ${projectScope(user)}
     order by p.created_at desc`;
}

export const HEADS = ["material", "labour", "subcontract", "overhead", "other"] as const;

export async function getProjectOverview(user: SessionUser, id: string) {
  const [project] = await sql`
    select p.*, c.name as client_name, u.full_name as pm_name, q.number as quotation_number
      from projects p join partners c on c.id = p.client_id left join users u on u.id = p.pm_id left join quotations q on q.id = p.quotation_id
     where p.id = ${id} and p.company_id = ${user.companyId} ${projectScope(user)}`;
  if (!project) return null;

  const [budget, committed, actual, milestones, mrs, pos, invoices, members] = await Promise.all([
    sql`select cost_head, sum(planned)::bigint as v from budget_lines where project_id = ${id} group by cost_head`,
    sql`select cost_head, sum(committed)::bigint as v from project_committed where project_id = ${id} group by cost_head`,
    sql`select cost_head, sum(amount)::bigint as v from analytic_lines where project_id = ${id} and kind = 'cost' group by cost_head`,
    sql`select m.*, s.trigger from milestones m left join payment_schedule_lines s on s.id = m.schedule_line_id where m.project_id = ${id} order by s.sort_order nulls last, m.created_at`,
    sql`select id, number, status, needed_by, created_at from material_requests where project_id = ${id} order by created_at desc`,
    sql`select po.id, po.number, po.state, po.total, v.name as vendor_name from purchase_orders po join partners v on v.id = po.vendor_id where po.project_id = ${id} order by po.created_at desc`,
    sql`select id, number, state, payment_state, invoice_kind, amount_total, move_date from moves where project_id = ${id} and type in ('out_invoice','out_refund') order by created_at desc`,
    sql`select u.id, u.full_name, u.role from project_members pm join users u on u.id = pm.user_id where pm.project_id = ${id} order by u.full_name`,
  ]);

  const pick = (rows: { cost_head: string; v: number }[], h: string) => Number(rows.find((r) => r.cost_head === h)?.v ?? 0);
  const heads = HEADS.map((h) => {
    const b = pick(budget as never, h), c = pick(committed as never, h), a = pick(actual as never, h);
    return { head: h, budget: b, committed: c, actual: a, forecast: Math.max(b, a + c) };
  }).filter((r) => r.budget || r.committed || r.actual);

  const sum = (k: "budget" | "committed" | "actual" | "forecast") => heads.reduce((s, r) => s + r[k], 0);
  const billed = invoices.filter((i) => i.state === "posted").reduce((s, i) => s + Number(i.amount_total), 0);
  const totals = { budget: sum("budget"), committed: sum("committed"), actual: sum("actual"), forecast: sum("forecast"), billed };
  return {
    project, heads, totals, milestones, mrs, pos, invoices, members,
    forecastMargin: Number(project.contract_value) - totals.forecast,
  };
}

export async function addProjectMember(user: SessionUser, projectId: string, userId: string) {
  await assertProject(user, projectId);
  const [u] = await sql`select id from users where id = ${userId} and company_id = ${user.companyId} and active`;
  if (!u) throw new UserError("User not found.");
  await sql`insert into project_members (company_id, project_id, user_id) values (${user.companyId}, ${projectId}, ${userId}) on conflict do nothing`;
}

export async function listUsers(user: SessionUser) {
  return sql<{ id: string; full_name: string; role: string }[]>`select id, full_name, role from users where company_id = ${user.companyId} and active order by full_name`;
}

export async function setProjectPhase(user: SessionUser, projectId: string, phase: string) {
  await assertProject(user, projectId);
  if (phase === "on_site") {
    // Dubai fit-outs can't start on site until the required permits are approved.
    const [{ n }] = await sql`select count(*)::int as n from permits where project_id = ${projectId} and required_for_site and status <> 'approved'`;
    if (n > 0) throw new UserError(`${n} required permit(s) aren't approved yet. Approve them before moving the project on site.`);
  }
  await sql`update projects set phase = ${phase} where id = ${projectId}`;
}
