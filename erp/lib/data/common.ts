import "server-only";
import type { SessionUser } from "../auth";
import { sql, type Tx } from "../db";
import { yearDubai } from "../dates";
import { UserError } from "../guard";
import { isProjectScoped } from "../permissions";

/** SQL fragment limiting a `projects` alias to what this user may see. */
export function projectScope(user: SessionUser, alias = "p") {
  return isProjectScoped(user.role)
    ? sql`and ${sql(alias)}.id in (select project_id from project_members where user_id = ${user.id})`
    : sql``;
}

/** Throws unless the user may see this project. */
export async function assertProject(user: SessionUser, projectId: string, db: Tx | typeof sql = sql) {
  const [p] = await db`select p.id from projects p where p.id = ${projectId} and p.company_id = ${user.companyId} ${projectScope(user)}`;
  if (!p) throw new UserError("Project not found, or you're not a member of it.");
}

/** Next gapless document number, e.g. INV/2026/00001. Must run inside the posting transaction. */
export async function nextNumber(tx: Tx, companyId: string, docType: string): Promise<string> {
  const [{ n }] = await tx<{ n: string }[]>`select next_doc_number(${companyId}, ${docType}, ${yearDubai()}::smallint) as n`;
  return n;
}

export async function accountId(tx: Tx | typeof sql, companyId: string, code: string): Promise<string> {
  const [a] = await tx`select id from accounts where company_id = ${companyId} and code = ${code}`;
  if (!a) throw new Error(`account ${code} missing`);
  return a.id;
}

export async function journalId(tx: Tx | typeof sql, companyId: string, code: string): Promise<string> {
  const [j] = await tx`select id from journals where company_id = ${companyId} and code = ${code}`;
  if (!j) throw new Error(`journal ${code} missing`);
  return j.id;
}

export async function audit(tx: Tx, user: SessionUser, table: string, recordId: string, action: "insert" | "update" | "state", after?: unknown) {
  await tx`insert into audit_log (company_id, user_id, table_name, record_id, action, after)
           values (${user.companyId}, ${user.id}, ${table}, ${recordId}, ${action}, ${after === undefined ? null : tx.json(after as never)})`;
}
