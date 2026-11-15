import "server-only";
import type { SessionUser } from "../auth";
import { sql } from "../db";
import { can } from "../permissions";
import { projectScope } from "./common";

export async function getDashboard(user: SessionUser) {
  const scope = projectScope(user);
  const [[k], approvals] = await Promise.all([
    sql`
      select
        (select count(*)::int from projects p where p.company_id = ${user.companyId} and p.phase not in ('closed') ${scope}) as active_projects,
        (select coalesce(sum(p.contract_value),0)::bigint from projects p where p.company_id = ${user.companyId} and p.phase not in ('closed') ${scope}) as contract_value,
        (select coalesce(sum(m.amount_residual),0)::bigint from moves m where m.company_id = ${user.companyId} and m.type = 'out_invoice' and m.state = 'posted' and m.payment_state in ('not_paid','partial')) as receivables,
        (select coalesce(sum(m.amount_residual),0)::bigint from moves m where m.company_id = ${user.companyId} and m.type = 'out_invoice' and m.state = 'posted' and m.payment_state in ('not_paid','partial') and m.due_date < current_date) as overdue,
        (select coalesce(sum(pc.committed),0)::bigint from project_committed pc join projects p on p.id = pc.project_id where p.company_id = ${user.companyId} ${scope}) as committed,
        (select count(*)::int from leads l where l.company_id = ${user.companyId} and l.stage in ('new','site_visit','estimating','quoted')) as open_leads`,
    Promise.all([
      can(user.role, "mr.approve")
        ? sql`select mr.id, mr.number, p.code as project_code from material_requests mr join projects p on p.id = mr.project_id
               where mr.company_id = ${user.companyId} and mr.status = 'submitted' ${scope} order by mr.created_at limit 10`
        : Promise.resolve([]),
      can(user.role, "po.edit")
        ? sql`select mr.id, mr.number, p.code as project_code from material_requests mr join projects p on p.id = mr.project_id
               where mr.company_id = ${user.companyId} and mr.status in ('approved','partly_ordered') order by mr.created_at limit 10`
        : Promise.resolve([]),
      can(user.role, "po.confirm")
        ? sql`select id, number from purchase_orders where company_id = ${user.companyId} and state = 'draft' order by created_at limit 10`
        : Promise.resolve([]),
      can(user.role, "stock.receive")
        ? sql`select po.id, po.number, p.code as project_code from purchase_orders po left join projects p on p.id = po.project_id
               where po.company_id = ${user.companyId} and po.state = 'purchase'
                 and exists (select 1 from purchase_order_lines l where l.purchase_order_id = po.id and l.qty_received < l.quantity)
               order by po.confirmed_at limit 10`
        : Promise.resolve([]),
      can(user.role, "invoice.post")
        ? sql`select id, invoice_kind, amount_total from moves where company_id = ${user.companyId} and type = 'out_invoice' and state = 'draft' order by created_at limit 10`
        : Promise.resolve([]),
    ]),
  ]);
  const [mrToApprove, mrToOrder, poToConfirm, poToReceive, invToPost] = approvals;
  return { k, mrToApprove, mrToOrder, poToConfirm, poToReceive, invToPost };
}
