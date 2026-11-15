import "server-only";
import type { SessionUser } from "../auth";
import { sql } from "../db";
import { addDays, todayDubai } from "../dates";
import { UserError } from "../guard";
import { vatFils } from "../money";
import { accountId, assertProject, audit, journalId, nextNumber, projectScope } from "./common";

/**
 * Draft a client invoice for one milestone of the project's payment schedule.
 * The slice supports the advance only (F06). Milestone and progress invoices
 * with advance deduction and retention come in milestone 2 (build-log.md).
 */
export async function draftAdvanceInvoice(user: SessionUser, projectId: string, milestoneId: string): Promise<string> {
  await assertProject(user, projectId);
  return sql.begin(async (tx) => {
    const [m] = await tx`
      select m.*, s.trigger, s.pct_of_contract, p.client_id, p.code, p.contract_value
        from milestones m join payment_schedule_lines s on s.id = m.schedule_line_id join projects p on p.id = m.project_id
       where m.id = ${milestoneId} and m.project_id = ${projectId} for update of m`;
    if (!m) throw new UserError("Milestone not found.");
    if (m.trigger !== "advance") throw new UserError("Only the advance can be invoiced in this version. Milestone billing is coming next.");
    if (m.invoiced) throw new UserError("This advance has already been invoiced.");
    const [existing] = await tx`select id from move_lines where milestone_id = ${milestoneId} limit 1`;
    if (existing) throw new UserError("A draft invoice for this advance already exists.");

    const [partner] = await tx`select payment_terms_days from partners where id = ${m.client_id}`;
    const [vat] = await tx`select id, rate from taxes where company_id = ${user.companyId} and scope = 'sale' and kind = 'standard' and active limit 1`;
    const journal = await journalId(tx, user.companyId, "INV");
    const advAcc = await accountId(tx, user.companyId, "2200");
    const base = Number(m.amount);
    const tax = vatFils(base, vat.rate);
    const today = todayDubai();
    const [mv] = await tx`
      insert into moves (company_id, type, journal_id, partner_id, project_id, invoice_kind, move_date, due_date,
                         amount_untaxed, amount_tax, amount_total, amount_residual)
      values (${user.companyId}, 'out_invoice', ${journal}, ${m.client_id}, ${projectId}, 'advance', ${today},
              ${addDays(today, partner?.payment_terms_days ?? 30)}, ${base}, ${tax}, ${base + tax}, ${base + tax}) returning id`;
    // Draft holds only the product line; receivable and VAT lines are built when posting.
    await tx`insert into move_lines (company_id, move_id, account_id, partner_id, project_id, label, quantity, unit_price, tax_id, credit, milestone_id)
             values (${user.companyId}, ${mv.id}, ${advAcc}, ${m.client_id}, ${projectId},
                     ${`${m.name} - ${m.pct_of_contract}% of contract ${m.code}`}, 1, ${base}, ${vat.id}, ${base}, ${milestoneId})`;
    await audit(tx, user, "moves", mv.id, "insert", { kind: "advance" });
    return mv.id as string;
  });
}

/**
 * Post a client invoice. Posting rule (advance, UAE VAT on advance payments):
 *   Dr 1100 Trade receivables (total)
 *   Cr 2200 Advances from customers (untaxed)   <- already on the draft
 *   Cr 2100 VAT payable (VAT)
 * The number comes from the gapless INV sequence inside this transaction; the
 * database refuses the post if it doesn't balance or the period is locked.
 * An e-invoice row is queued for the Accredited Service Provider.
 */
export async function postInvoice(user: SessionUser, moveId: string) {
  await sql.begin(async (tx) => {
    const [m] = await tx`select * from moves where id = ${moveId} and company_id = ${user.companyId} for update`;
    if (!m) throw new UserError("Invoice not found.");
    if (m.state !== "draft") throw new UserError("Only a draft can be posted.");
    if (m.type !== "out_invoice") throw new UserError("Only client invoices can be posted here.");
    if (m.project_id) await assertProject(user, m.project_id, tx);

    const recAcc = await accountId(tx, user.companyId, "1100");
    const lines = await tx`select ml.*, t.rate, t.account_id as tax_account from move_lines ml left join taxes t on t.id = ml.tax_id where ml.move_id = ${moveId}`;
    let base = 0, vat = 0;
    const byTax = new Map<string, { account: string; base: number; vat: number; taxId: string }>();
    for (const l of lines) {
      base += Number(l.credit);
      if (l.tax_id) {
        const v = vatFils(Number(l.credit), Number(l.rate));
        vat += v;
        const e = byTax.get(l.tax_id) ?? { account: l.tax_account, base: 0, vat: 0, taxId: l.tax_id };
        e.base += Number(l.credit); e.vat += v; byTax.set(l.tax_id, e);
      }
    }
    for (const t of byTax.values()) {
      if (t.vat > 0) await tx`insert into move_lines (company_id, move_id, account_id, partner_id, label, tax_id, tax_base_amount, credit)
                              values (${user.companyId}, ${moveId}, ${t.account}, ${m.partner_id}, 'VAT 5%', ${t.taxId}, ${t.base}, ${t.vat})`;
    }
    await tx`insert into move_lines (company_id, move_id, account_id, partner_id, project_id, label, debit)
             values (${user.companyId}, ${moveId}, ${recAcc}, ${m.partner_id}, ${m.project_id}, 'Receivable', ${base + vat})`;
    const number = await nextNumber(tx, user.companyId, "INV");
    await tx`update moves set number = ${number}, state = 'posted', posted_by = ${user.id},
                              amount_untaxed = ${base}, amount_tax = ${vat}, amount_total = ${base + vat}, amount_residual = ${base + vat}
             where id = ${moveId}`;
    await tx`update milestones set invoiced = true where id in (select milestone_id from move_lines where move_id = ${moveId} and milestone_id is not null)`;
    await tx`insert into einvoices (company_id, move_id, provider, status) values (${user.companyId}, ${moveId}, 'not_configured', 'pending')`;
    await audit(tx, user, "moves", moveId, "state", { state: "posted", number });
  });
}

export async function deleteDraftInvoice(user: SessionUser, moveId: string) {
  const r = await sql`delete from moves where id = ${moveId} and company_id = ${user.companyId} and state = 'draft' and number is null returning id`;
  if (!r.length) throw new UserError("Only an unposted draft can be deleted. Posted invoices are reversed with a credit note.");
}

export async function listInvoices(user: SessionUser) {
  return sql`
    select m.id, m.number, m.state, m.payment_state, m.invoice_kind, m.move_date, m.due_date, m.amount_total, m.amount_residual,
           c.name as client_name, p.code as project_code
      from moves m join partners c on c.id = m.partner_id left join projects p on p.id = m.project_id
     where m.company_id = ${user.companyId} and m.type in ('out_invoice','out_refund')
       and (m.project_id is null or exists (select 1 from projects p where p.id = m.project_id ${projectScope(user)}))
     order by m.created_at desc`;
}

export async function getInvoice(user: SessionUser, id: string) {
  const [inv] = await sql`
    select m.*, c.name as client_name, c.name_ar as client_name_ar, c.trn as client_trn, c.address as client_address,
           p.code as project_code, p.name as project_name, e.status as einvoice_status, e.provider as einvoice_provider
      from moves m join partners c on c.id = m.partner_id left join projects p on p.id = m.project_id left join einvoices e on e.move_id = m.id
     where m.id = ${id} and m.company_id = ${user.companyId} and m.type in ('out_invoice','out_refund')`;
  if (!inv) return null;
  if (inv.project_id) await assertProject(user, inv.project_id);
  const lines = await sql`
    select ml.*, a.code as account_code, a.name as account_name, t.name as tax_name, t.rate as tax_rate
      from move_lines ml join accounts a on a.id = ml.account_id left join taxes t on t.id = ml.tax_id
     where ml.move_id = ${id} order by ml.debit desc, ml.created_at`;
  const [company] = await sql`select name, name_ar, trn, address from companies where id = ${user.companyId}`;
  return { inv, lines, company };
}

export async function listJournal(user: SessionUser) {
  type MoveRow = { id: string; number: string; type: string; move_date: string; amount_total: number; journal_code: string; partner_name: string | null; project_code: string | null };
  const moves = await sql<MoveRow[]>`
    select m.id, m.number, m.type, m.move_date, m.amount_total, j.code as journal_code, pt.name as partner_name, p.code as project_code
      from moves m join journals j on j.id = m.journal_id left join partners pt on pt.id = m.partner_id left join projects p on p.id = m.project_id
     where m.company_id = ${user.companyId} and m.state = 'posted'
     order by m.posted_at desc limit 200`;
  const ids = moves.map((m) => m.id);
  const lines = ids.length
    ? await sql`select ml.move_id, ml.label, ml.debit, ml.credit, a.code, a.name from move_lines ml join accounts a on a.id = ml.account_id
                 where ml.move_id in ${sql(ids)} order by ml.debit desc, a.code`
    : [];
  return moves.map((m) => ({ ...m, lines: lines.filter((l) => l.move_id === m.id) }));
}
