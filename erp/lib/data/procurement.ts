import "server-only";
import type { SessionUser } from "../auth";
import { sql } from "../db";
import { UserError } from "../guard";
import { todayDubai } from "../dates";
import { lineFils, vatFils } from "../money";
import { accountId, assertProject, audit, journalId, nextNumber, projectScope } from "./common";

// ---------- Material requests (S19) ----------

export async function listProducts(user: SessionUser) {
  return sql<{ id: string; sku: string; name: string; uom: string; standard_cost: number }[]>`
    select id, sku, name, uom, standard_cost from products where company_id = ${user.companyId} and active order by category, name`;
}

export async function listVisibleProjects(user: SessionUser) {
  return sql<{ id: string; code: string; name: string }[]>`
    select p.id, p.code, p.name from projects p where p.company_id = ${user.companyId} and p.phase <> 'closed' ${projectScope(user)} order by p.code desc`;
}

export async function listMaterialRequests(user: SessionUser) {
  return sql`
    select mr.id, mr.number, mr.status, mr.needed_by, mr.created_at, p.code as project_code, p.name as project_name, u.full_name as requested_by_name,
           (select count(*)::int from material_request_lines l where l.material_request_id = mr.id) as line_count
      from material_requests mr join projects p on p.id = mr.project_id left join users u on u.id = mr.requested_by
     where mr.company_id = ${user.companyId} ${projectScope(user)}
     order by mr.created_at desc`;
}

export async function createMaterialRequest(user: SessionUser, d: { project_id: string; needed_by: string | null; notes: string | null; lines: { product_id: string; quantity: number }[] }) {
  await assertProject(user, d.project_id);
  if (!d.lines.length) throw new UserError("Add at least one item.");
  return sql.begin(async (tx) => {
    const number = await nextNumber(tx, user.companyId, "MR");
    const [mr] = await tx`insert into material_requests (company_id, number, project_id, requested_by, needed_by, notes)
                          values (${user.companyId}, ${number}, ${d.project_id}, ${user.id}, ${d.needed_by}, ${d.notes}) returning id`;
    for (const l of d.lines) {
      const [p] = await tx`select id from products where id = ${l.product_id} and company_id = ${user.companyId}`;
      if (!p) throw new UserError("Unknown product.");
      await tx`insert into material_request_lines (company_id, material_request_id, product_id, quantity) values (${user.companyId}, ${mr.id}, ${l.product_id}, ${l.quantity})`;
    }
    await audit(tx, user, "material_requests", mr.id, "insert");
    return mr.id as string;
  });
}

export async function getMaterialRequest(user: SessionUser, id: string) {
  const [mr] = await sql`
    select mr.*, p.code as project_code, p.name as project_name, u.full_name as requested_by_name
      from material_requests mr join projects p on p.id = mr.project_id left join users u on u.id = mr.requested_by
     where mr.id = ${id} and mr.company_id = ${user.companyId} ${projectScope(user)}`;
  if (!mr) return null;
  const lines = await sql`
    select l.*, pr.name as product_name, pr.sku, pr.uom, pr.standard_cost
      from material_request_lines l join products pr on pr.id = l.product_id where l.material_request_id = ${id} order by pr.name`;
  const pos = await sql`select po.id, po.number, po.state, v.name as vendor_name from purchase_orders po join partners v on v.id = po.vendor_id where po.material_request_id = ${id}`;
  return { mr, lines, pos };
}

export async function setMaterialRequestStatus(user: SessionUser, id: string, from: string[], to: string) {
  return sql.begin(async (tx) => {
    const [mr] = await tx`select project_id, status from material_requests where id = ${id} and company_id = ${user.companyId} for update`;
    if (!mr) throw new UserError("Material request not found.");
    await assertProject(user, mr.project_id, tx);
    if (!from.includes(mr.status)) throw new UserError(`A ${mr.status.replace(/_/g, " ")} request can't be changed that way.`);
    await tx`update material_requests set status = ${to} where id = ${id}`;
    await audit(tx, user, "material_requests", id, "state", { status: to });
  });
}

export async function listVendors(user: SessionUser) {
  return sql<{ id: string; name: string }[]>`select id, name from partners where company_id = ${user.companyId} and is_vendor and active order by name`;
}

// ---------- Purchase orders (S20, S21) ----------

export async function createPurchaseOrderFromMR(user: SessionUser, mrId: string, vendorId: string, prices: Record<string, number>) {
  return sql.begin(async (tx) => {
    const [mr] = await tx`select * from material_requests where id = ${mrId} and company_id = ${user.companyId} for update`;
    if (!mr) throw new UserError("Material request not found.");
    if (!["approved", "partly_ordered"].includes(mr.status)) throw new UserError("The request has to be approved before ordering.");
    const [vendor] = await tx`select id from partners where id = ${vendorId} and company_id = ${user.companyId} and is_vendor`;
    if (!vendor) throw new UserError("Choose a vendor.");
    const [site] = await tx`select id from locations where project_id = ${mr.project_id} and type = 'site'`;
    const [vat] = await tx`select id, rate from taxes where company_id = ${user.companyId} and scope = 'purchase' and kind = 'standard' and active limit 1`;
    const lines = await tx`select l.id, l.product_id, l.quantity - l.qty_ordered as open_qty from material_request_lines l
                            where l.material_request_id = ${mrId} and l.quantity > l.qty_ordered`;
    if (!lines.length) throw new UserError("Everything on this request is already ordered.");

    const number = await nextNumber(tx, user.companyId, "PO");
    const [po] = await tx`insert into purchase_orders (company_id, number, vendor_id, project_id, material_request_id, deliver_to_location_id, buyer_id)
                          values (${user.companyId}, ${number}, ${vendorId}, ${mr.project_id}, ${mrId}, ${site?.id ?? null}, ${user.id}) returning id`;
    let subtotal = 0, tax = 0;
    for (const l of lines) {
      const price = prices[l.id];
      if (!(price >= 0)) throw new UserError("Enter a unit price for every line.");
      await tx`insert into purchase_order_lines (company_id, purchase_order_id, product_id, mr_line_id, quantity, unit_price, tax_id, cost_head)
               values (${user.companyId}, ${po.id}, ${l.product_id}, ${l.id}, ${l.open_qty}, ${price}, ${vat?.id ?? null}, 'material')`;
      await tx`update material_request_lines set qty_ordered = qty_ordered + ${l.open_qty} where id = ${l.id}`;
      const base = lineFils(l.open_qty, price);
      subtotal += base;
      tax += vat ? vatFils(base, vat.rate) : 0;
    }
    await tx`update purchase_orders set subtotal = ${subtotal}, vat_amount = ${tax}, total = ${subtotal + tax} where id = ${po.id}`;
    const [{ open }] = await tx`select count(*)::int as open from material_request_lines where material_request_id = ${mrId} and quantity > qty_ordered`;
    await tx`update material_requests set status = ${open ? "partly_ordered" : "ordered"} where id = ${mrId}`;
    await audit(tx, user, "purchase_orders", po.id, "insert", { from_mr: mrId });
    return po.id as string;
  });
}

export async function listPurchaseOrders(user: SessionUser) {
  return sql`
    select po.id, po.number, po.state, po.total, po.created_at, v.name as vendor_name, p.code as project_code,
           (select coalesce(sum(quantity),0) from purchase_order_lines where purchase_order_id = po.id) as qty,
           (select coalesce(sum(qty_received),0) from purchase_order_lines where purchase_order_id = po.id) as qty_received
      from purchase_orders po join partners v on v.id = po.vendor_id left join projects p on p.id = po.project_id
     where po.company_id = ${user.companyId} and (po.project_id is null or true ${projectScope(user)})
     order by po.created_at desc`;
}

export async function getPurchaseOrder(user: SessionUser, id: string) {
  const [po] = await sql`
    select po.*, v.name as vendor_name, v.trn as vendor_trn, p.code as project_code, p.name as project_name, mr.number as mr_number, loc.name as deliver_to
      from purchase_orders po join partners v on v.id = po.vendor_id left join projects p on p.id = po.project_id
      left join material_requests mr on mr.id = po.material_request_id left join locations loc on loc.id = po.deliver_to_location_id
     where po.id = ${id} and po.company_id = ${user.companyId}`;
  if (!po) return null;
  if (po.project_id) await assertProject(user, po.project_id);
  const lines = await sql`
    select l.*, pr.name as product_name, pr.sku, pr.uom from purchase_order_lines l join products pr on pr.id = l.product_id
     where l.purchase_order_id = ${id} order by pr.name`;
  const receipts = await sql`select id, number, state, done_at from pickings where purchase_order_id = ${id} order by created_at`;
  return { po, lines, receipts };
}

export async function confirmPurchaseOrder(user: SessionUser, id: string) {
  const r = await sql`update purchase_orders set state = 'purchase', confirmed_at = now()
                      where id = ${id} and company_id = ${user.companyId} and state in ('draft','sent','to_approve') returning id`;
  if (!r.length) throw new UserError("Only a draft purchase order can be confirmed.");
}

export async function cancelPurchaseOrder(user: SessionUser, id: string) {
  await sql.begin(async (tx) => {
    const [po] = await tx`select state, material_request_id from purchase_orders where id = ${id} and company_id = ${user.companyId} for update`;
    if (!po) throw new UserError("Purchase order not found.");
    if (!["draft", "sent", "to_approve"].includes(po.state)) throw new UserError("A confirmed order can't be cancelled here. Receive or return the goods instead.");
    await tx`update material_request_lines m set qty_ordered = greatest(m.qty_ordered - l.quantity, 0)
               from purchase_order_lines l where l.purchase_order_id = ${id} and l.mr_line_id = m.id`;
    await tx`update purchase_orders set state = 'cancelled' where id = ${id}`;
    if (po.material_request_id) {
      await tx`update material_requests mr set status = case
                 when not exists (select 1 from material_request_lines where material_request_id = mr.id and qty_ordered > 0) then 'approved'
                 else 'partly_ordered' end
               where id = ${po.material_request_id}`;
    }
  });
}

// ---------- Goods receipt (S25) and project cost ----------

/**
 * Receive goods against a confirmed PO into the project's site location.
 * Posting rule (architecture.md): goods delivered to a site become project cost on receipt.
 *   Dr 5000 Project costs - materials (project)   Cr 2050 Goods received not invoiced
 * The project cost line in analytic_lines is written from the stock move (unique per move).
 */
export async function receivePurchaseOrder(user: SessionUser, poId: string, qtys: Record<string, number>) {
  return sql.begin(async (tx) => {
    const [po] = await tx`select * from purchase_orders where id = ${poId} and company_id = ${user.companyId} for update`;
    if (!po) throw new UserError("Purchase order not found.");
    if (po.state !== "purchase") throw new UserError("Confirm the purchase order before receiving goods.");
    if (po.project_id) await assertProject(user, po.project_id, tx);
    const [vendorLoc] = await tx`select id from locations where company_id = ${user.companyId} and type = 'vendor' limit 1`;
    const to = po.deliver_to_location_id;
    if (!vendorLoc || !to) throw new UserError("The delivery location is missing on this order.");

    const lines = await tx`select * from purchase_order_lines where purchase_order_id = ${poId} for update`;
    const take = lines
      .map((l) => ({ l, q: Number(qtys[l.id] ?? 0) }))
      .filter((x) => x.q > 0);
    if (!take.length) throw new UserError("Enter the quantity received for at least one line.");
    for (const { l, q } of take) {
      if (q > l.quantity - l.qty_received + 1e-9) throw new UserError("You can't receive more than is still open on a line.");
    }

    const number = await nextNumber(tx, user.companyId, "GRN");
    const [pk] = await tx`insert into pickings (company_id, number, kind, purchase_order_id, project_id, from_location_id, to_location_id, state, done_at, done_by)
                          values (${user.companyId}, ${number}, 'receipt', ${poId}, ${po.project_id}, ${vendorLoc.id}, ${to}, 'done', now(), ${user.id}) returning id`;

    const journal = await journalId(tx, user.companyId, "STK");
    const costAcc = await accountId(tx, user.companyId, "5000");
    const grniAcc = await accountId(tx, user.companyId, "2050");
    let total = 0;
    const today = todayDubai();
    const [mv] = await tx`insert into moves (company_id, type, journal_id, partner_id, project_id, purchase_order_id, move_date, amount_total)
                          values (${user.companyId}, 'entry', ${journal}, ${po.vendor_id}, ${po.project_id}, ${poId}, ${today}, 0) returning id`;
    for (const { l, q } of take) {
      const unitCost = Math.round(l.unit_price * po.fx_rate);
      const [sm] = await tx`insert into stock_moves (company_id, picking_id, product_id, po_line_id, quantity, unit_cost, from_location_id, to_location_id, project_id, state, done_at)
                            values (${user.companyId}, ${pk.id}, ${l.product_id}, ${l.id}, ${q}, ${unitCost}, ${vendorLoc.id}, ${to}, ${po.project_id}, 'done', now()) returning id`;
      await tx`update purchase_order_lines set qty_received = qty_received + ${q} where id = ${l.id}`;
      const amount = lineFils(q, unitCost);
      total += amount;
      if (po.project_id) {
        await tx`insert into analytic_lines (company_id, project_id, cost_head, kind, source_table, source_id, line_date, amount, description)
                 values (${user.companyId}, ${po.project_id}, ${l.cost_head}, 'cost', 'stock_moves', ${sm.id}, ${today}, ${amount}, ${"Received on " + number})`;
      }
      await tx`insert into move_lines (company_id, move_id, account_id, partner_id, project_id, cost_head, label, product_id, quantity, debit)
               values (${user.companyId}, ${mv.id}, ${costAcc}, ${po.vendor_id}, ${po.project_id}, ${l.cost_head}, ${number}, ${l.product_id}, ${q}, ${amount})`;
    }
    await tx`insert into move_lines (company_id, move_id, account_id, partner_id, label, credit)
             values (${user.companyId}, ${mv.id}, ${grniAcc}, ${po.vendor_id}, ${number}, ${total})`;
    const jv = await nextNumber(tx, user.companyId, "JV");
    await tx`update moves set amount_total = ${total}, amount_untaxed = ${total}, number = ${jv}, state = 'posted', posted_by = ${user.id} where id = ${mv.id}`;
    await audit(tx, user, "pickings", pk.id, "insert", { po: poId, total });
    return pk.id as string;
  });
}

export async function stockOnHand(user: SessionUser) {
  return sql`
    select s.quantity, s.value, pr.name as product_name, pr.sku, pr.uom, l.name as location_name, l.type as location_type, p.code as project_code
      from stock_on_hand s join products pr on pr.id = s.product_id join locations l on l.id = s.location_id left join projects p on p.id = l.project_id
     where s.company_id = ${user.companyId} and l.type in ('warehouse','site') and s.quantity <> 0
     order by l.type desc, l.name, pr.name`;
}
