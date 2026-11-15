// End-to-end test of the vertical slice (F01 -> F02 -> F03 -> F06) across roles.
// Needs the app running (npm run build && npm start) on BASE_URL and a seeded DB.
// Saves screenshots to ../replica/clone-screens/ for /replica-diff.
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { createRequire } from "node:module";
import postgres from "postgres";
import { loadEnv } from "./env.mjs";

// Playwright is preinstalled globally (not a project dependency); CommonJS resolution finds it.
const { chromium } = createRequire(import.meta.url)("playwright");

loadEnv();
const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const SHOTS = join(import.meta.dirname, "..", "..", "replica", "clone-screens");
mkdirSync(SHOTS, { recursive: true });
const sql = postgres(process.env.DATABASE_URL, {
  onnotice: () => {},
  // bigint and numeric come back as strings by default; amounts here are fils and fit in a JS number.
  types: {
    bigint: { to: 20, from: [20], serialize: String, parse: Number },
    numeric: { to: 1700, from: [1700], serialize: String, parse: Number },
  },
});

const errors = [];
const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok, detail }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  " + detail : ""}`); };

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
page.on("console", (m) => { if (m.type() === "error") errors.push(`${page.url()}: ${m.text()}`); });
page.on("pageerror", (e) => errors.push(`${page.url()}: ${e.message}`));

const shot = async (id) => page.screenshot({ path: join(SHOTS, `${id}.png`), fullPage: true });
const url = () => new URL(page.url()).pathname;

async function login(email) {
  await ctx.clearCookies();
  await page.goto(`${BASE}/login`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("demo1234");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(`${BASE}/`);
}

try {
  // ---- Access control before anything exists
  await page.goto(`${BASE}/`);
  check("signed-out user is sent to login", url() === "/login");
  await shot("S01");
  await page.getByLabel("Email").fill("pm@demo.local");
  await page.getByLabel("Password").fill("wrong-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  check("wrong password shows an error", await page.getByRole("alert").isVisible());

  // ---- F01 Enquiry to signed quotation (PM)
  await login("pm@demo.local");
  await shot("S02");
  await page.goto(`${BASE}/leads/new`);
  const title = `E2E villa fit-out ${Date.now()}`;
  await page.getByLabel("Title").fill(title);
  await page.getByLabel("Or new client name").fill("E2E Client (test)");
  await page.getByLabel("Site address").fill("Villa 7, Dubai Hills");
  await page.getByLabel("Client's budget (AED)").fill("250000");
  await page.getByRole("button", { name: "Create lead" }).click();
  await page.waitForURL(/\/leads\/[0-9a-f-]{36}$/);
  check("lead created", (await page.getByRole("heading", { level: 1 }).textContent())?.includes(title));
  await shot("S05");

  await page.getByRole("button", { name: "Start BOQ estimate" }).first().click();
  await page.waitForURL(/\/estimates\//);
  const add = page.getByLabel("Add item from rate library");
  for (const i of [1, 3, 5]) await add.selectOption({ index: i });
  await page.getByLabel("Quantity, line 1").fill("120");
  await page.getByLabel("Quantity, line 2").fill("150");
  await page.getByLabel("Quantity, line 3").fill("8");
  await page.getByRole("button", { name: "Save and approve" }).click();
  await page.getByText("Saved and approved").waitFor();
  check("BOQ saved and approved", true);
  await shot("S07");

  await page.getByRole("button", { name: "Create quotation" }).click();
  await page.waitForURL(/\/quotations\//);
  await page.getByRole("button", { name: "Mark as sent" }).click();
  await page.getByText("Sent", { exact: true }).waitFor();
  await page.getByLabel("Signed by (client's name)").fill("Test Client Signatory");
  await page.getByRole("button", { name: "Record signature" }).click();
  await page.getByRole("button", { name: "Create project" }).waitFor();
  await shot("S09");

  // ---- F02 Signed quote becomes a project
  await page.getByRole("button", { name: "Create project" }).click();
  await page.waitForURL(/\/projects\/[0-9a-f-]{36}$/);
  const projectId = url().split("/").pop();
  const [proj] = await sql`select p.code, p.contract_value, (select sum(planned)::bigint from budget_lines where project_id = p.id) as budget,
                                  (select count(*)::int from milestones where project_id = p.id) as milestones,
                                  (select count(*)::int from locations where project_id = p.id and type = 'site') as sites
                             from projects p where p.id = ${projectId}`;
  check("project created with budget, milestones and site location", proj.budget > 0 && proj.milestones === 4 && proj.sites === 1, `${proj.code}, budget ${proj.budget / 100} AED, contract ${proj.contract_value / 100} AED`);

  // ---- F03 Site needs material (PM raises and approves)
  await page.getByRole("link", { name: "Request materials" }).click();
  await page.waitForURL(/requests\/new/);
  await page.getByLabel("Item 1", { exact: true }).selectOption({ label: "Gypsum board 12.5 mm (sheet)" });
  await page.getByLabel("Quantity 1", { exact: true }).fill("200");
  await page.getByLabel("Item 2", { exact: true }).selectOption({ label: "Porcelain tile 60x60 (m2)" });
  await page.getByLabel("Quantity 2", { exact: true }).fill("160");
  await page.getByRole("button", { name: "Create request" }).click();
  await page.waitForURL(/\/procurement\/requests\/[0-9a-f-]{36}$/);
  const mrUrl = page.url();
  await page.getByRole("button", { name: "Submit for approval" }).click();
  await page.getByRole("button", { name: "Approve" }).waitFor();
  await page.getByRole("button", { name: "Approve" }).click();
  await page.getByText("Approved", { exact: true }).waitFor();
  check("material request submitted and approved", true);
  await shot("S19");

  // ---- Purchase creates and confirms the PO
  await login("purchase@demo.local");
  await page.goto(mrUrl);
  await page.getByLabel("Vendor").selectOption({ label: "Emirates Gypsum Trading (demo)" });
  await page.getByRole("button", { name: "Create draft PO" }).click();
  await page.waitForURL(/\/purchase\/[0-9a-f-]{36}$/);
  const poUrl = page.url();
  await page.getByRole("button", { name: "Confirm order" }).click();
  await page.getByText("Confirmed", { exact: true }).waitFor();
  check("purchase order created and confirmed", true);
  await shot("S21");
  const [committed] = await sql`select coalesce(sum(committed),0)::bigint as v from project_committed where project_id = ${projectId}`;
  check("confirmed PO shows as committed cost", committed.v > 0, `${committed.v / 100} AED`);

  // ---- Stores receives part at site (partial receipt)
  await login("stores@demo.local");
  await page.goto(`${poUrl}/receive`);
  await page.getByLabel("Received now: Gypsum board 12.5 mm").fill("150");
  await shot("S25");
  await page.getByRole("button", { name: "Confirm receipt" }).click();
  await page.waitForURL(/done=received/);
  const [cost] = await sql`select coalesce(sum(amount),0)::bigint as actual from analytic_lines where project_id = ${projectId} and kind = 'cost'`;
  const [c2] = await sql`select coalesce(sum(committed),0)::bigint as v from project_committed where project_id = ${projectId}`;
  check("receipt moved cost from committed to actual", cost.actual > 0 && c2.v < committed.v && cost.actual + c2.v === committed.v,
    `actual ${cost.actual / 100}, committed ${c2.v / 100} (was ${committed.v / 100})`);
  await page.goto(`${BASE}/inventory`);
  await shot("S26");

  // ---- F06 Bill the advance: PM drafts, accounts posts
  await login("pm@demo.local");
  await page.goto(`${BASE}/projects/${projectId}`);
  await page.getByRole("button", { name: "Invoice advance" }).click();
  await page.waitForURL(/\/accounting\/invoices\/[0-9a-f-]{36}$/);
  const invUrl = page.url();
  check("PM can draft but not post", (await page.getByRole("button", { name: "Post invoice" }).count()) === 0);

  await login("accounts@demo.local");
  await page.goto(invUrl);
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Post invoice" }).click();
  await page.getByRole("heading", { name: /Tax invoice INV\// }).waitFor();
  await shot("S31");
  const [inv] = await sql`select number, amount_untaxed, amount_tax, amount_total from moves where id = ${invUrl.split("/").pop()}`;
  const expectedAdvance = Math.round(proj.contract_value * 0.3);
  check("advance invoice posted: 30% + 5% VAT, numbered", inv.amount_untaxed === expectedAdvance && inv.amount_tax === Math.round(expectedAdvance * 0.05) && /^INV\/\d{4}\/\d{5}$/.test(inv.number),
    `${inv.number}: ${inv.amount_untaxed / 100} + VAT ${inv.amount_tax / 100}`);
  await page.goto(`${BASE}/print/invoices/${invUrl.split("/").pop()}`);
  check("bilingual tax invoice prints", await page.getByText("فاتورة ضريبية").isVisible());
  await shot("S31-print");
  await page.goto(`${BASE}/accounting/journal`);
  await shot("S35");

  // ---- Project overview reflects it all
  await login("owner@demo.local");
  await page.goto(`${BASE}/projects/${projectId}`);
  await shot("S11");
  await page.goto(`${BASE}/projects`);
  await shot("S10");
  await page.goto(`${BASE}/`);
  await shot("S02-owner");

  // ---- Ledger integrity
  const [bal] = await sql`select count(*)::int as unbalanced from (select move_id from move_lines ml join moves m on m.id = ml.move_id where m.state = 'posted' group by move_id having sum(debit) <> sum(credit)) x`;
  check("every posted entry balances", bal.unbalanced === 0);
  const [dup] = await sql`select count(*)::int as n from (select source_table, source_id from analytic_lines group by 1,2 having count(*) > 1) x`;
  check("no cost counted twice", dup.n === 0);

  // ---- Permissions
  await login("site@demo.local");
  const before = errors.length;
  const r = await page.goto(`${BASE}/projects/${projectId}`);
  check("site engineer who isn't a member can't open the project", r.status() === 404);
  errors.splice(before); // the 404 above is expected; the browser logs it as a console error
  await page.goto(`${BASE}/accounting/invoices`);
  check("site engineer can't open invoices", url() === "/forbidden");
  await page.goto(`${BASE}/subcontract`);
  check("unbuilt screens show a placeholder", await page.getByText("planned but not built yet").isVisible());

  // ---- Mobile width: no horizontal page scroll on key screens
  await login("pm@demo.local");
  await page.setViewportSize({ width: 390, height: 844 });
  for (const [id, path] of [["S02-mobile", "/"], ["S11-mobile", `/projects/${projectId}`], ["S07-mobile", "/leads"]]) {
    await page.goto(`${BASE}${path}`);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check(`no sideways page scroll at 390px: ${path}`, overflow <= 1, `overflow ${overflow}px`);
    await shot(id);
  }
} catch (e) {
  check("run completed", false, String(e?.message ?? e).split("\n")[0]);
  await page.screenshot({ path: join(SHOTS, "_failure.png"), fullPage: true }).catch(() => {});
} finally {
  check("no console errors", errors.length === 0, errors.slice(0, 3).join(" | "));
  await browser.close();
  await sql.end();
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} checks passed`);
  process.exit(failed ? 1 : 0);
}
