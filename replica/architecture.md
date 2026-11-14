# Architecture: interiors project ERP (rebuilds the features of Odoo's project, purchase, inventory, accounting and HR apps, plus fit-out workflows)

One company in Dubai, internal use only. Built from `replica/recon.md` and
`replica/features.csv`. The SQL is in `replica/schema.sql`, the first
migration, which has been tested on Postgres 16.

Design principle: **one web app and one Postgres database. No
microservices.** Odoo's module architecture isn't copied. Only its features are.

## Stack

| layer | choice | why |
| --- | --- | --- |
| web | Next.js 15 (App Router) + TypeScript | Server Components and Server Actions keep every database call on the server, which the access rules below depend on. It also has the largest ecosystem and the most hireable skill set |
| UI | Tailwind + shadcn/ui, TanStack Table, Recharts | ERP screens are mostly forms, editable tables and charts. These are proven, unstyled building blocks, and replica-design supplies the tokens |
| site / mobile | PWA from the same Next.js app (installable, offline queue in IndexedDB) | Site engineers need daily reports (DPR), material requests, attendance and photos on a phone with weak signal. A PWA avoids a second codebase and app store reviews. Expo comes later only if a PWA proves too limited |
| database | Postgres 16 on **Supabase** | Managed, with backups and point-in-time restore, and Storage and Auth from the same vendor. Supabase has no UAE region, so use the nearest one (Mumbai or Frankfurt). **If you need data held in the UAE** (a client contract, an auditor, a regulator), run the same schema on AWS RDS in `me-central-1` (UAE). Nothing in the app changes |
| ORM | Drizzle | SQL-first. It maps cleanly to the hand-written schema, with typed queries and plain SQL migrations |
| auth | Supabase Auth: email + password, optional Microsoft sign-in if the company uses Microsoft 365 | Identity only. Permissions live in the app's `users.role` and `project_members` tables |
| payments | **None** (no Stripe) | This is an internal ERP. Clients pay by bank transfer or cheque, including post-dated cheques, which are **recorded** in the ERP rather than collected through it |
| e-invoicing | The Accredited Service Provider (ASP) you appoint, through its REST API | Required by UAE law from 1 Jan 2027 or 1 Jul 2027, depending on revenue. The ERP builds the invoice payload, sends it, and stores the clearance status |
| email | Resend | Sends approvals, reminders, quotes and invoices. Simple API, with DKIM/SPF on your own domain |
| jobs | Inngest | Scheduled jobs in the Asia/Dubai time zone, plus retried, idempotent steps for e-invoice submission. No worker server to run |
| files | Supabase Storage, in private buckets with short-lived signed URLs | Drawings, site photos, receipts, contracts and employee documents. Photos are compressed in the browser before upload |
| PDF | HTML → PDF with headless Chromium (Playwright on a small worker, or `@sparticuz/chromium` in a function) with embedded Noto Naskh Arabic | Bilingual English/Arabic tax invoices need correct right-to-left text and letter shaping. Most JS PDF libraries get Arabic wrong |
| Excel | ExcelJS | Report exports, the payroll master report, and imports for opening balances and the rate library |
| hosting | Vercel, with functions pinned to the same region as the database | Zero-ops hosting with preview deploys for every pull request |
| validation | Zod, shared by forms and server actions | One schema validates both the client and the server |

## Schema

**Tables: 76, plus 2 views** (`stock_on_hand`, `project_committed`).
**Access rules: data-layer checks** in the server code, not RLS.

The schema has been tested on Postgres 16. The smoke tests checked:
- gapless invoice numbers
- an unbalanced journal entry is refused when posted
- posted entries can't be edited or deleted
- the period lock date is enforced
- overlapping leave and a second open check-in are refused
- a project can have only one site location
- costs can't be charged to a project twice
- committed cost and stock on hand calculate correctly

Conventions, as the skill requires:
- `id uuid default gen_random_uuid()`, plus `created_at` and `updated_at`
  (kept current by triggers), on all 76 tables.
- `company_id` on everything as the owner column. There is one company today,
  but the column leaves room for a second trade licence or a branch later.
- **Money is `bigint` fils** (1 AED = 100 fils) with a `currency` column.
  Foreign-currency documents store their own currency and `fx_rate`, and
  ledger lines store both AED and the original currency amount.
- Quantities are `numeric(14,3)`. Rates and FX rates are `numeric(14,4)`.
- Every timestamp is `timestamptz` (UTC). Business dates (invoice date, leave
  dates, DPR date) are `date`.
- Every status field has a `check` constraint. Every foreign key has an
  explicit `on delete` rule: `restrict` for anything financial, `cascade` for
  child lines, `set null` for optional links.
- Every foreign key and every filter or sort column is indexed.

The hard rules are enforced by the database, not the UI:

| rule | how |
| --- | --- |
| Tax invoice numbers are sequential with no gaps | `doc_sequences` + `next_doc_number()`, which row-locks the counter inside the posting transaction. A failed post rolls back, so no number is lost |
| A journal entry only posts when debits equal credits | trigger `check_move_post` |
| Posted entries are never edited, only reversed | triggers `check_move_post` and `protect_posted_lines` |
| Nothing posts into a locked period | `fiscal_locks.lock_date`, checked in the posting trigger |
| One cost is charged to a project only once | `analytic_lines unique (source_table, source_id)` |
| No overlapping leave for one employee | exclusion constraint on `daterange` (btree_gist) |
| One running contract per employee | exclusion constraint |
| Only one open check-in per employee | partial unique index `attendances_one_open` |
| One site stock location per project | partial unique index on `locations (project_id) where type = 'site'` |
| A bank file imported twice creates no duplicates | `bank_statement_lines unique (journal_id, import_hash)` |
| Each invoice goes to the e-invoicing provider exactly once | `einvoices unique (move_id)` + `idempotency_key` |
| A DPR synced twice from the phone isn't duplicated | `daily_reports.client_uuid unique`, plus one DPR per project per day |

**The rule the whole ERP rests on:** every cost document writes exactly one
`analytic_lines` row per project line, in the same transaction that posts it.
That covers posted bills, subcontractor bills, stock issued to site,
validated timesheets, posted expenses and payslip labour split by timesheet.
Profitability, budget vs actual and analytics only ever read
`analytic_lines`, `budget_lines` and `project_committed`. To split one bill
across two projects, split it into two lines.

### Who can see what (data-layer checks)

Browsers never get a database connection or the Supabase anon key for
tables. Every Server Action and route handler starts with:

```ts
const user = await requireUser();                  // session -> users row, active
authorize(user, "purchase_order.confirm", { projectId, amount });  // throws 403
// every query is built through scoped(user) which adds company_id = user.company_id
// and, for project-scoped roles, project_id in (user's project_members)
```

| role | sees | can do |
| --- | --- | --- |
| owner, admin | everything | everything. Only admin manages users, approval rules and lock dates |
| project_manager | their projects (project_members) | leads, BOQ, quotes, projects, tasks, VOs, approve MRs, DPRs and subcontractor bills on their projects |
| site_engineer | their projects | DPR, material requests, snags, attendance for site labour, receive goods at site |
| purchase | all projects' MRs and POs | RFQs, quote comparison, POs, vendors, rate contracts |
| stores | stock and pickings | GRN, issue and transfer, stock adjustments with approval |
| accounts | all finance | invoices, bills, payments, bank, journal entries, VAT, e-invoicing, lock dates |
| hr | all HR | employees, documents, contracts, leave, attendance, payroll, WPS |
| viewer | read-only dashboards | — |

The permission matrix lives in one file (`lib/permissions.ts`) and has a unit
test for every role × action pair.

## API

Server Actions for mutations, and route handlers for files, exports and
webhooks. The paths below are the logical routes. Who can call each one is
checked by `authorize()`, and the "who" column lists the minimum role (owner
and admin can always call).

| method path | does | who | input | output | flow |
| --- | --- | --- | --- | --- | --- |
| POST /auth/login | sign in | anyone | email, password | session | — |
| GET /dashboard | KPI tiles + my approvals count | any user | period | kpis, approvals | F13 |
| GET /approvals | my pending approvals | any approver | filters | approval list | F03-F11 |
| POST /approvals/:id/decide | approve or refuse, then move the document on | approver on that step | decision, comment | updated doc | F03-F11 |
| GET/POST /leads | list, create lead | PM | lead fields | lead | F01 |
| PATCH /leads/:id/stage | move stage (lost needs reason) | PM | stage, lost_reason | lead | F01 |
| POST /leads/:id/measurements | add measurement + photos | PM, site_engineer | area, dims, files | measurement | F01 |
| POST /estimates | new BOQ (or new version of one) | PM | lead_id, from_version? | estimate | F01 |
| PUT /estimates/:id/lines | save BOQ lines in one go (bulk upsert) | PM | lines[] | totals | F01 |
| POST /estimates/:id/approve | lock the BOQ | PM | — | estimate | F01 |
| GET/POST /rate-items | rate library, CSV import | PM, purchase | items / csv | items | F01 |
| POST /quotations | quote from approved BOQ | PM | estimate_id, terms, schedule[] | quotation | F01 |
| POST /quotations/:id/send | email PDF + sign link | PM | message | sent quote | F01 |
| POST /quotations/:id/sign | client signs (token link, no login) | client via token | name, signature | signed quote | F01 |
| POST /quotations/:id/project | create project; seed budget, milestones, tasks, site location, folders | PM | pm_id, dates | project | F02 |
| GET /projects, /projects/:id | list, overview with profitability, budget vs committed vs actual | project member | filters | project, numbers | F02, F13 |
| PATCH /projects/:id | phase, health, dates (phase on_site needs required permits approved) | PM | fields | project | F02 |
| POST /projects/:id/updates | status update snapshot | PM | health, %, notes | update | F02 |
| GET/PUT /projects/:id/budget | budget lines | PM, accounts | lines | budget | F02 |
| CRUD /projects/:id/tasks | tasks, sub-tasks, dependencies, assignees, stage moves | project member | task fields | task | F02 |
| POST /tasks/:id/timesheets | log hours (cost snapshot) | employee on project | date, hours | timesheet | F10 |
| CRUD /projects/:id/milestones | milestones, mark reached | PM | fields | milestone | F06 |
| POST /projects/:id/dpr | create or sync DPR (idempotent on client_uuid) | site_engineer | report, manpower[], photos | dpr | F08 |
| POST /dpr/:id/approve | approve DPR | PM | — | dpr | F08 |
| CRUD /projects/:id/variations | VO with lines | PM | VO fields, lines | vo | F09 |
| POST /variations/:id/send, /sign | send to client, client approves | PM / client token | — | vo; approval updates contract_value + budget | F09 |
| CRUD /projects/:id/snags | snag list | project member | fields, photo | snag | F12 |
| CRUD /projects/:id/permits | permits checklist + documents | PM | fields, files | permit | F02 |
| CRUD /folders, /documents | folders, upload, new version, share link | project member | file | document | — |
| POST /material-requests | site request against BOQ (flags over_boq) | site_engineer, PM | project_id, lines[] | MR | F03 |
| POST /material-requests/:id/submit | starts the approval chain | requester | — | MR | F03 |
| POST /material-requests/:id/issue-from-stock | fulfil from store, no PO | stores | lines[] | picking | F03 |
| POST /rfqs | RFQs to n vendors from MR lines (tender group) | purchase | mr_id, vendor_ids[] | rfqs | F03 |
| POST /rfqs/:id/send | email RFQ PDF | purchase | — | rfq sent | F03 |
| GET /rfqs/compare/:group | line-by-line comparison | purchase | — | matrix | F03 |
| POST /rfqs/:id/confirm | confirm PO (approval if over rule; cancel alternatives) | purchase | cancel_alternatives | PO | F03 |
| CRUD /vendors, /agreements | vendor master, rate contracts | purchase | fields | vendor, agreement | F03 |
| POST /pickings/receipt | GRN against PO (partial → backorder) | stores, site_engineer | po_id, lines[], rejected | picking | F03 |
| POST /pickings/transfer | issue, transfer, return, scrap (no negative stock) | stores | from, to, lines[] | picking; analytic cost on issue | F03 |
| GET /stock | on hand and value by location | stores, purchase, PM | filters | rows | F03 |
| CRUD /work-orders | subcontract work order | PM, purchase | fields, lines | WO | F05 |
| POST /work-orders/:id/bills | measurement bill (advance, retention) | site_engineer | period, qty[] | subcon bill | F05 |
| POST /subcon-bills/:id/verify, /approve, /post | verify (site), approve (PM), post (accounts) | per step | — | bill; journal entry + analytic | F05 |
| POST /invoices | client invoice: advance, milestone, progress %, VO, retention release, regular | accounts, PM (draft) | project_id, kind, lines | draft move | F06 |
| POST /moves/:id/post | post invoice, bill or entry: number, balance check, analytic lines, queue e-invoice | accounts | — | posted move | F04, F06 |
| POST /moves/:id/reverse | credit note or reversal | accounts | reason, date | reversal move | F06 |
| POST /moves/:id/send | email invoice PDF (bilingual) | accounts | — | sent | F06 |
| POST /bills/from-po/:poId | draft bill from received quantities (3-way match) | accounts | — | draft bill | F04 |
| POST /payments | receipt or payment, allocate to invoices/bills, PDC support | accounts | lines, allocations | payment + move | F04, F06 |
| POST /bank/:journalId/import | statement import (CSV / MT940 / OFX), deduplicated | accounts | file | lines | F04, F06 |
| POST /bank/lines/:id/match | reconcile line to payment or invoice | accounts | target | matched | F04 |
| CRUD /accounts, /journals, /taxes | chart of accounts, journals, VAT codes | accounts | fields | rows | — |
| PUT /settings/lock-dates | period lock | admin, accounts | date | lock | — |
| GET /reports/:name | P&L, balance sheet, trial balance, GL, aged AR/AP, cash flow, VAT return, CT worksheet | accounts, owner | period, filters | report (+ xlsx) | F13 |
| POST /expenses, /expense-reports/:id/submit | log expense with receipt, submit | employee | fields, receipt | expense, report | F07 |
| POST /expense-reports/:id/post, /reimburse | post to ledger + analytic, pay or add to payslip | accounts | — | move / payment | F07 |
| CRUD /employees, /employees/:id/documents | employee master, document expiries | hr | fields, files | employee | F10 |
| CRUD /contracts | contract with allowances, leave days, social insurance | hr | fields | contract | F10 |
| POST /attendance/check-in, /check-out | check in/out (web, mobile, kiosk), optional project | employee / kiosk token | location?, project_id | attendance | F10 |
| POST /attendance/:id/overtime | approve overtime | manager, hr | decision | attendance | F10 |
| POST /leave-requests | request leave (balance + overlap checked) | employee | type, dates | request | F11 |
| CRUD /leave-types, /allocations, /public-holidays | leave setup | hr | fields | rows | F11 |
| POST /payroll/batches | generate payslips for period | hr | period | batch + payslips | F10 |
| POST /payroll/batches/:id/confirm | lock payslips, journal entry (incl. gratuity + leave provisions), project labour split | hr, accounts | — | batch done | F10 |
| GET /payroll/batches/:id/wps | WPS salary file (SIF) | hr | — | file | F10 |
| POST /employees/:id/offboard | departure: end-of-service payslip (gratuity, leave balance) | hr | reason, date | EOS payslip | F10 |
| GET /analytics/:view | project profitability, budget vs actual, procurement spend, AR/AP, labour | owner, accounts, PM (own) | filters | pivot data (+ xlsx) | F13 |
| CRUD /users, /approval-rules, /sequences | admin settings | admin | fields | rows | — |
| GET /files/:id | signed download URL (permission-checked) | owner of parent record | — | redirect | — |
| GET /share/:token | public link for a shared document / quote sign page | anyone with token (expiring) | — | file / page | F01, F09 |

**That is 70 routes.** CRUD rows count once.

**Webhooks in:**
- `POST /webhooks/einvoice/:provider` receives clearance or rejection
  callbacks, if your ASP offers them. The signature is verified, and it
  updates `einvoices` idempotently by `provider_reference`.
- Nothing else. Bank data arrives as imported files.

**Webhooks out:** none. Notifications go by email only.

**Jobs (Inngest, times in Asia/Dubai):**

| job | schedule | does |
| --- | --- | --- |
| einvoice.submit | on event `move.posted` (out_invoice/out_refund), retried with backoff | builds the payload and sends it to the ASP with `idempotency_key`. Stores the response, and marks the invoice `rejected` with the reason |
| einvoice.poll | every 10 min | polls the ASP for anything `submitted` but not yet cleared |
| fx.rates | daily 16:30 | fetches Central Bank of the UAE rates for USD, EUR, CNY and GBP into `fx_rates` |
| expiry.alerts | daily 07:00 | emails HR and the owner about employee documents, trade and contractor licences, and project permits expiring within 60, 30 and 7 days |
| invoices.overdue | daily 09:00 | lists overdue receivables for accounts, with optional reminder emails to clients |
| dpr.missing | daily 20:00 | tells the PM about any `on_site` project with no DPR today |
| quotes.expire | daily 00:15 | marks quotes past `valid_until` as expired |
| approvals.digest | daily 08:00 | sends each approver a digest of what's pending |
| tasks.recurring | daily 00:30 | creates recurring tasks |
| backups.verify | weekly Sun 03:00 | restores last night's backup into a scratch database and runs a row-count check |

## The parts that bite

- **Time zones.** Dubai is UTC+4 all year with no daylight saving. Even so,
  store `timestamptz` in UTC. Work out "today" in `Asia/Dubai` on the server
  before using it in jobs, DPR dates and leave days. The UAE government
  weekend is Saturday–Sunday, but private companies vary, so the working week
  is a company setting used by leave-day counts and overtime.
- **Idempotency.**
  - The PWA's offline queue retries, so DPRs carry `client_uuid`.
  - E-invoice submissions carry `idempotency_key`.
  - Bank imports are deduplicated by `import_hash`.
  - Analytic lines are unique per source row.
  - Every "post" action is a no-op when the document is already posted.
- **Races.**
  - Document numbers come from a row-locked counter in the same transaction,
    so two accountants posting at once never share or skip a number.
  - Stock issues lock the product/location balance (`select … for update`
    on a per-product advisory lock) and refuse negative stock.
  - Payment allocation re-checks the invoice's remaining balance inside the
    transaction, so two receipts can't over-pay one invoice.
  - A double-clicked approval hits `approvals unique (doc_type, doc_id, step)`
    and a status check.
- **VAT rounding.** Calculate VAT per line in fils (round half up) and sum the
  lines. Store the rounded tax lines, so the VAT return adds up stored values
  instead of recalculating. Agree the method with your accountant before go-live.
- **Accounting correctness.**
  - Generate journal entries from documents in one place
    (`lib/posting/*.ts`, one module per document type), with golden-file tests.
  - An accountant signs off the posting rules for each type: advance,
    retention, reverse charge, gratuity provision and the rest.
- **E-invoicing format.** The exact payload depends on the UAE technical
  specification and on your chosen ASP. Put it behind one adapter interface,
  `EInvoiceProvider.submit(move) → status`, so you can change provider
  without touching posting.
- **Arabic on documents.** The UI is English. Tax invoices are bilingual and
  right-to-left, with embedded Arabic fonts. Test the PDFs with real Arabic
  names and addresses early.
- **Offline.** Only the DPR, material requests, attendance and photos work
  offline (queued in IndexedDB, synced when back online). Everything
  financial needs a connection, which avoids sync conflicts on money.
- **File sizes.** There is a 50 MB cap per file. Site photos are resized in
  the browser to about 2,000 px wide before upload. Drawings (PDF/DWG) upload
  as they are.
- **Search.** Use Postgres `pg_trgm` indexes on partner, product, project and
  employee names. No separate search service is needed at this size.
- **Realtime.** Not needed. The approval count refreshes on navigation and every 60 seconds.
- **Email deliverability.** Send from your own domain with SPF, DKIM and
  DMARC set, so quotes and invoices don't land in spam.
- **Multi-tenancy.** Not needed: this is one company. `company_id` is still on
  every row and in every query, so a second company or branch is a data
  change, not a rewrite.
- **Privacy and retention.**
  - The UAE PDPL governs personal data. Employee data tied to payroll or VAT
    records is archived and anonymised, never hard-deleted.
  - Keep financial records at least as long as the FTA requires. Confirm the
    retention periods for VAT and corporate tax with your accountant.
  - Back up daily, and test a restore weekly.

## Build order

Each milestone ends with something people can use. The screen numbers (S-IDs) refer to `recon.md`.

**1. Vertical slice (2–3 weeks).** It proves the stack, posting, costing and the project dashboard.
- **Screens:** S01 login, then S04/S05 lead → S07 BOQ (simple) → S09 quote
  (PDF, mark signed) → S11 project created with budget → S19 material
  request → S21 PO → S25 receipt at site → S31 advance invoice posted → S11
  shows cost vs budget and revenue.
- **Tables:** companies, users, doc_sequences, partners, accounts, journals,
  taxes, products, leads, estimates, boq_lines, quotations,
  payment_schedule_lines, projects, project_members, budget_lines,
  locations, material_requests(+lines), purchase_orders(+lines), pickings,
  stock_moves, moves, move_lines, analytic_lines.
- **Routes:** /auth/login, /leads, /estimates, /quotations, /quotations/:id/project, /projects/:id, /material-requests, /rfqs/:id/confirm, /pickings/receipt, /invoices, /moves/:id/post.

**2. Must-haves, by area** (the rest of recon phase 1, about 8–10 weeks)
- **Core:** roles and permissions, approvals inbox and rules (S03, S44),
  audit log, comments, PDFs, list filters, Excel export.
- **Estimating:** rate library (S08), BOQ versions, payment schedule.
- **Projects:** tasks kanban, statuses and milestones (S13, S14), project
  updates, budget vs committed vs actual (S12), the permits checklist that
  blocks the `on_site` phase, and documents (S18).
- **Site:** DPR with manpower and photos (S15), snags (S17).
- **Procurement and stores:** RFQ to several vendors with comparison (S20,
  S22), vendors (S24), issue, transfer and return (S27), stock on hand (S26),
  issue-from-stock on material requests, and the over-BOQ warning.
- **Billing:** milestone, progress % and advance deduction (S30, S31), credit
  notes, receipts (S33), bilingual VAT tax invoices.
- **Expenses and time:** expenses with project and receipt (S37), timesheets (S40).
- **HR basics:** employee master with document expiry alerts (S38).
- **Analytics:** cross-project profitability and budget vs actual (S43, projects only).

**3. Must-haves, money** (recon phase 2, about 8 weeks)
- Vendor bills with 3-way matching (S32), payments with post-dated cheques,
  bank import and reconciliation (S34), and journal entries and chart of
  accounts (S35).
- Financial reports (S36), VAT return export, lock dates.
- **E-invoicing through your ASP.** Have it live before your legal go-live date.
- Subcontractor work orders and measurement bills with retention (S28, S29).
- Variation orders (S16) with billing, and retention release.

**4. Should-haves** (recon phase 3, about 6–8 weeks)
- Attendance with a kiosk and site muster roll (S39), overtime approval,
  leave (S41).
- UAE payroll (S42): allowances, sick leave tiers, unpaid leave, gratuity
  and leave provisions, end-of-service payslip, WPS file, and labour cost
  split to projects.
- Rate contracts (S23), corporate tax worksheet, cash flow forecast,
  procurement analytics, offline PWA, and Gantt.
- **Could-haves come after these:** landed costs, lot and serial tracking,
  recruitment, appraisals, fixed assets, batch payments.

**5. Fixes from replica-entrepreneur.** Not run yet. Run
`/replica-entrepreneur` after milestone 2 to read what Odoo and other
fit-out ERP users complain about, and fold the fixes in here.
