# Recon map: Odoo 18 (web), as the reference for an interiors project ERP

Scope: a project-based ERP for an interiors fit-out company. It covers the
whole business except design: leads and estimates (BOQ), projects and site
execution, procurement, stores, subcontractors, client billing, accounts, HR
and payroll, and analytics. Design tools (moodboards, product selection,
renders) are out of scope.
For: one interiors company in Dubai, UAE, for internal use only (one company, not multi-tenant SaaS).
Base currency is AED. UAE rules apply: 5% VAT, corporate tax, e-invoicing,
WPS payroll and end-of-service gratuity. See "UAE requirements" below.
Date: 2026-11-14

## Sources

Odoo is the reference because it is the closest public match to every
module asked for, and because it allocates costs to projects through analytic
accounts. Only Odoo's public user documentation was read. No Odoo account was
used, and no source code, private APIs or network traffic.

Odoo does not cover the **interiors-specific** parts: BOQ estimating,
variation orders, site progress reports, subcontractor measurement bills,
retention and the snag list. Those come from common fit-out practice. They
are marked `src: domain` below, and their confidence is lower than items
documented in Odoo.

| # | source | URL | notes |
| --- | --- | --- | --- |
| 1 | Project docs | https://www.odoo.com/documentation/18.0/applications/services/project.html | project, tasks, sub-tasks, dependencies, recurring tasks |
| 2 | Project dashboard | https://www.odoo.com/documentation/18.0/applications/services/project/project_management/project_dashboard.html | milestones, budgets, project updates (On Track / At Risk / Off Track / On Hold / Done) |
| 3 | Project profitability | https://www.odoo.com/documentation/18.0/applications/services/project/project_management/project_profitability.html | revenue and cost columns, cost sources (timesheets, POs, materials, expenses, bills) |
| 4 | Task stages and statuses | https://www.odoo.com/documentation/18.0/applications/services/project/tasks/task_stages_statuses.html | custom stages, five fixed statuses |
| 5 | Timesheets | https://www.odoo.com/documentation/18.0/applications/services/timesheets.html | billing rates, time off entries |
| 6 | Field Service | https://www.odoo.com/documentation/18.0/applications/services/field_service.html | on-site tasks, itinerary, worksheets |
| 7 | Purchase | https://www.odoo.com/documentation/18.0/applications/inventory_and_mrp/purchase.html | RFQ, blanket orders, tenders, templates, bill control, reports |
| 8 | RFQs | https://www.odoo.com/documentation/18.0/applications/inventory_and_mrp/purchase/manage_deals/rfq.html | RFQ dashboard (To Send / Waiting / Late), vendor pricelists |
| 9 | Bill control / 3-way matching | https://www.odoo.com/documentation/18.0/applications/inventory_and_mrp/purchase/manage_deals/control_bills.html | ordered vs received qty, Should Be Paid: Yes / No / Exception |
| 10 | Blanket orders | https://www.odoo.com/documentation/18.0/applications/inventory_and_mrp/purchase/manage_deals/blanket_orders.html | rate contracts with vendors, Draft → Confirmed |
| 11 | Call for tenders | https://www.odoo.com/documentation/18.0/applications/inventory_and_mrp/purchase/manage_deals/calls_for_tenders.html | alternative RFQs, line comparison, cancel alternatives |
| 12 | Inventory | https://www.odoo.com/documentation/18.0/applications/inventory_and_mrp/inventory.html | warehouses, locations, transfers, valuation, landed costs, reordering |
| 13 | Sales | https://www.odoo.com/documentation/18.0/applications/sales/sales.html | quotations, templates, optional products, margins, invoicing policies |
| 14 | Milestone invoicing | https://www.odoo.com/documentation/18.0/applications/sales/sales/invoicing/milestone.html | milestone products, invoice on reached |
| 15 | Down payments | https://www.odoo.com/documentation/18.0/applications/sales/sales/invoicing/down_payment.html | advance invoices, deduction on final invoice |
| 16 | Accounting | https://www.odoo.com/documentation/18.0/applications/finance/accounting.html | CoA, journals, taxes, AR/AP, payments, bank reconciliation, assets, year-end closing |
| 17 | Customer invoices | https://www.odoo.com/documentation/18.0/applications/finance/accounting/customer_invoices.html | create → confirm → send → pay → follow-up |
| 18 | Vendor bills | https://www.odoo.com/documentation/18.0/applications/finance/accounting/vendor_bills.html | PO matching, Posted, In Payment / Partial / Paid, aged payable |
| 19 | Analytic accounting | https://www.odoo.com/documentation/18.0/applications/finance/accounting/reporting/analytic_accounting.html | analytic accounts, plans, distribution models |
| 20 | Budgets | https://www.odoo.com/documentation/18.0/applications/finance/accounting/reporting/budget.html | analytic budgets and financial budgets |
| 21 | Expenses | https://www.odoo.com/documentation/18.0/applications/finance/expenses.html | categories, receipts, reports, approve, post, reimburse, re-invoice |
| 22 | Approve expenses | https://www.odoo.com/documentation/18.0/applications/finance/expenses/approve_expenses.html | To Submit / Submitted / Approved / Posted / Done / Refused |
| 23 | HR | https://www.odoo.com/documentation/18.0/applications/hr.html | employees, attendance, payroll, time off, appraisals, fleet |
| 24 | Employees | https://www.odoo.com/documentation/18.0/applications/hr/employees.html | employee tabs, departments, onboarding/offboarding, equipment |
| 25 | Attendances | https://www.odoo.com/documentation/18.0/applications/hr/attendances.html | check in/out, kiosk, overtime approval |
| 26 | Time off | https://www.odoo.com/documentation/18.0/applications/hr/time_off.html | types, allocations, accrual plans, public holidays |
| 27 | Payroll | https://www.odoo.com/documentation/18.0/applications/hr/payroll.html | contracts, structures, salary rules, work entries, payslips, batches |
| 28 | Recruitment | https://www.odoo.com/documentation/18.0/applications/hr/recruitment.html | job positions, applicants (should/could) |
| 29 | Documents | https://www.odoo.com/documentation/18.0/applications/productivity/documents.html | folders, tags, requests, share links, access rights |
| 30 | Sign | https://www.odoo.com/documentation/18.0/applications/productivity/sign.html | e-sign templates, roles, sign order |
| 31 | Spreadsheet | https://www.odoo.com/documentation/18.0/applications/productivity/spreadsheet.html | pivot tables, global filters, charts on live data |
| 32 | Knowledge | https://www.odoo.com/documentation/18.0/applications/productivity/knowledge.html | internal SOPs (could) |
| 33 | UAE fiscal localisation | https://www.odoo.com/documentation/18.0/applications/finance/fiscal_localizations/united_arab_emirates.html | UAE chart of accounts, 5% VAT group, Central Bank FX rates, bilingual English/Arabic invoices with VAT per line |
| 34 | UAE payroll localisation | https://www.odoo.com/documentation/18.0/applications/hr/payroll/payroll_localizations/united_arab_emirates.html | end-of-service gratuity and monthly provision, annual leave provision, sick leave tiers, social insurance for nationals, DEWS, WPS report |
| 35 | UAE e-invoicing timeline (secondary) | https://www.hawksford.com/insights-and-guides/uae-e-invoicing | e-invoicing through an Accredited Service Provider (ASP); dates below. Confirm with the FTA and your accountant |
| 36 | UAE e-invoicing timeline (secondary) | https://tallysolutions.com/mena/uae-vat/uae-e-invoicing-timeline-2026-2027-complete-phase-by-phase-implementation-guide/ | phase-by-phase dates, used to cross-check row 35 |
| 37 | UAE corporate tax (secondary) | https://gulfnews.com/business/uae-corporate-tax-key-deadlines-thresholds-and-filing-rules-businesses-need-to-know-1.500668857 | 0% up to AED 375,000, 9% above; filed on EmaraTax within 9 months of year end |
| — | Approvals | https://www.odoo.com/documentation/18.0/applications/productivity/approvals.html | returned 404. Approval rules are inferred from the expense, time off and PO flows. |

There are no screenshots yet. `replica/screens/` is empty. Add screenshots
there if you open a free Odoo trial in your own account and click through it.

## Core loop

An enquiry becomes a costed BOQ quotation, and the approved quotation becomes
a project. Site requests for materials and labour flow through purchase,
stores and subcontractors. Every cost lands on that project. The client is
billed by progress or milestone, and the dashboard shows each project's
**budget vs actual and margin** in real time.

## Screens

| ID | screen | route / how to reach | purpose | key components | states seen |
| --- | --- | --- | --- | --- | --- |
| S01 | Login | /login | sign in, forgot password | form, input, button | filled, error, locked |
| S02 | Home dashboard | / | KPIs: active projects, revenue billed, receivables, payables, cash, overdue tasks, approvals waiting | stat tile, chart, list, approval inbox | empty, filled, loading |
| S03 | Approvals inbox | /approvals | everything waiting on me (PO, MR, expense, leave, VO, bill) | table, filter chips, approve/refuse buttons | empty, filled |
| S04 | Leads list / kanban | /crm | enquiries by stage (New, Site visit, Estimating, Quoted, Won, Lost) | kanban, table toggle, search | empty, filled |
| S05 | Lead form | /crm/:id | client, site address, scope, budget, source, site visit, activities | form, chatter, activity scheduler | new, filled |
| S06 | Site measurement | lead or project → Measurements | rooms/areas with dimensions, photos (src: domain) | repeatable rows, file upload | empty, filled |
| S07 | Estimate / BOQ builder | /estimates/:id | sections → items with qty, unit, material + labour + overhead rate, margin, total | grouped editable table, rate lookup, totals bar | draft, filled, locked after approval |
| S08 | Rate library | /settings/rates | standard item rates (material, labour, subcontract) used by the BOQ | table, import CSV | empty, filled |
| S09 | Quotation | /quotes/:id | client-facing quote from the BOQ: terms, payment schedule, optional items, PDF, e-sign | document preview, payment schedule table, send, sign | draft, sent, signed, expired, revised (v2, v3) |
| S10 | Projects list / kanban | /projects | all projects with status dot, PM, value, % complete, margin | kanban card, table, status dot | empty, filled |
| S11 | Project overview | /projects/:id | header (client, value, dates, PM), smart buttons, milestones, budget vs actual, profitability, latest update | stat tiles, milestone checklist, budget bars, tabs | new, on track, at risk, off track, on hold, done |
| S12 | Project budget | /projects/:id/budget | budget by cost head (material, labour, subcontract, overhead) from the BOQ; committed, actual, remaining | table with progress bars | no budget, filled, overrun |
| S13 | Tasks (kanban / list / Gantt) | /projects/:id/tasks | work packages by stage, assignees, deadlines, dependencies | kanban, Gantt, task card | empty, filled, late |
| S14 | Task form | /tasks/:id | description, sub-tasks, checklist, milestone, timesheets, attachments | form, sub-task list, chatter | in progress, changes requested, approved, done, cancelled |
| S15 | Daily progress report (DPR) | /projects/:id/dpr | per day: work done, manpower on site, materials used, photos, issues, weather (src: domain) | form, photo grid, manpower table | none today, submitted, approved |
| S16 | Variation orders | /projects/:id/variations | client-requested changes with cost, approval, effect on contract value (src: domain) | table, form, e-sign | draft, sent, approved, rejected |
| S17 | Snag list / handover | /projects/:id/snags | defects by room with photo, owner, status; handover checklist (src: domain) | table, photo, checklist | open, fixed, verified |
| S18 | Project documents | /projects/:id/documents | drawings, approvals, contracts, invoices by folder and tag, with versions | folder tree, file grid, preview, share link | empty, filled |
| S19 | Material request (indent) | /procurement/requests | site asks for materials against the project BOQ | form with BOQ item lookup, qty, needed-by | draft, submitted, approved, partly ordered, ordered, rejected |
| S20 | RFQ list (dashboard) | /purchase | RFQs and POs with To Send / Waiting / Late counts | stat tiles, table | empty, filled |
| S21 | RFQ / PO form | /purchase/:id | vendor, lines, project, delivery, terms; send, confirm, receive, bill | form, line table, smart buttons | RFQ, RFQ sent, to approve, purchase order, locked, cancelled |
| S22 | Quote comparison | RFQ → Alternatives | compare vendor quotes line by line, pick the cheapest or best | comparison table | 1 quote, many quotes |
| S23 | Rate contracts (blanket orders) | /purchase/agreements | agreed rates with vendors for a period | form, lines | draft, confirmed, expired |
| S24 | Vendors | /vendors | vendor and subcontractor master, categories, pricelists, bank, tax ID, rating | table, form | empty, filled |
| S25 | Goods receipt (GRN) | PO → Receive | received qty, rejected qty, location (store or site), photos | transfer form, line table | draft, ready, done, partial, backorder |
| S26 | Stock overview | /inventory | stock by store and site location, value, low stock | table, filters, stat tiles | empty, filled, low stock |
| S27 | Material issue / transfer / return | /inventory/transfers | move material store → site, site → site, site → store, scrap | transfer form | draft, ready, done, cancelled |
| S28 | Subcontractor work order | /subcontract/:id | scope, rates from the BOQ, project, retention %, schedule (src: domain) | form, line table | draft, issued, in progress, closed |
| S29 | Subcontractor measurement bill | work order → Bills | measured quantity per period × rate, less advance and retention (src: domain) | measurement table, totals | draft, verified, approved, posted, paid |
| S30 | Client invoices | /accounting/invoices | invoice list with Draft / Posted / In Payment / Paid / Overdue | table, filters, aging | empty, filled |
| S31 | Invoice form | /accounting/invoices/:id | lines (milestone, progress %, VO, advance deduction, retention), tax, PDF, send, register payment | form, totals, payment banner | draft, posted, in payment, partial, paid, credit note |
| S32 | Vendor bills | /accounting/bills | bills matched to PO/GRN, Should Be Paid (Yes / No / Exception) | table, form, PO matching | draft, posted, partial, paid, exception |
| S33 | Payments | /accounting/payments | receipts and payments, batch payments, allocation to invoices/bills | table, form | draft, posted, reconciled |
| S34 | Bank reconciliation | /accounting/bank | match statement lines to payments and invoices; reconciliation models | two-pane matcher | unmatched, matched |
| S35 | Journal entries / chart of accounts | /accounting/journal, /accounting/accounts | manual entries, account list, journals | table, form | draft, posted, reversed |
| S36 | Financial reports | /accounting/reports | P&L, balance sheet, cash flow, general ledger, trial balance, aged receivable/payable, tax return | report table with drill-down, period picker, export | empty period, filled |
| S37 | Expenses | /expenses | log expenses with receipt, project, category; expense reports | form, receipt upload, table | to submit, submitted, approved, posted, done, refused |
| S38 | Employees | /hr/employees | directory and employee form (work, private, contract, documents, equipment) | card grid, form with tabs | empty, filled, archived |
| S39 | Attendance | /hr/attendance | check in/out (kiosk/mobile), site labour muster roll, overtime | kiosk screen, table, approve overtime | checked in, checked out, error |
| S40 | Timesheets | /timesheets | hours per employee per project/task, weekly grid | grid, table | empty, filled, validated |
| S41 | Leave (time off) | /hr/leave | requests, allocations, balances, calendar, public holidays | calendar, form | to approve, approved, refused, cancelled |
| S42 | Payroll | /hr/payroll | contracts, salary structure, monthly payslip batch, payslips, accounting entry | batch list, payslip form | draft, waiting, done, paid, cancelled |
| S43 | Analytics hub | /analytics | project profitability, budget vs actual, cash flow forecast, procurement spend, receivables aging, labour productivity; pivot + chart + export | pivot table, charts, global filters | empty, filled, loading |
| S44 | Settings & users | /settings | company, taxes, number sequences, users and roles, approval rules, audit log | forms, role matrix | default, edited |

## Flows

```
F01 Enquiry to signed quotation
    S04 new lead -> S05 lead form -> S06 site measurement -> S07 BOQ -> S09 quotation -> send -> client e-signs
    happy path clicks: ~18 (target to beat: 14)
    edge: client asks for revision (quote v2), quote expires, optional items accepted or not, lead lost (capture reason)

F02 Signed quote becomes a project
    S09 signed -> "Create project" -> S11 overview (budget seeded from BOQ cost heads into S12, milestones from payment schedule, tasks from BOQ sections) -> S13
    happy path clicks: 3
    edge: project started before signature (advance received), BOQ changed after signing (needs a VO, F09)

F03 Site needs material
    S15/S13 -> S19 material request -> approve (S03) -> S20 RFQ to 2-3 vendors -> S22 compare -> S21 confirm PO -> S25 receive at site or store -> S27 issue to project
    happy path clicks: ~16
    edge: over BOQ quantity (warn + extra approval), stock already in store (issue directly, no PO), partial delivery (backorder), rejected items, urgent cash purchase (expense, F07)

F04 Vendor bill to payment (3-way match)
    S32 bill from PO -> match to GRN -> post -> S33 pay -> S34 reconcile
    happy path clicks: ~7
    edge: billed qty > received (Should Be Paid = Exception), price differs from PO, advance to vendor, partial payment, TDS/withholding tax

F05 Subcontractor works and gets paid
    S28 work order -> S15 progress -> S29 measurement bill -> verify (site engineer) -> approve (PM) -> post -> S33 pay
    happy path clicks: ~10
    edge: measured qty > work order qty, retention held until handover, advance recovered in instalments, deductions for damage

F06 Bill the client
    S11 milestone reached / progress % -> S31 invoice (milestone or progress %, less advance, less retention, plus approved VOs) -> post -> send -> S33 receipt -> S34 reconcile
    happy path clicks: ~8
    edge: advance (down payment) invoice before work starts, partial payment, overdue follow-up, credit note, retention release invoice at handover

F07 Staff expense claim
    S37 log expense + receipt + project -> report -> submit -> approve (S03) -> post -> reimburse (or in payslip)
    happy path clicks: ~7
    edge: refused (reset to draft), no receipt, re-invoice to client

F08 Daily site report
    S15 new DPR -> manpower, work done against tasks, materials consumed, photos -> submit -> PM approves
    happy path clicks: ~6
    edge: no network on site (offline draft), DPR missing for a day (alert)

F09 Variation order
    S16 new VO from client request -> cost it (BOQ lines) -> send -> client approves/e-signs -> budget (S12) and contract value updated -> billable in F06
    happy path clicks: ~8
    edge: rejected VO, VO that reduces scope (negative), work started before approval

F10 Monthly payroll
    S39 attendance + S41 leave -> S42 generate batch -> review payslips -> confirm -> accounting entry -> payment
    happy path clicks: ~6
    edge: overtime, mid-month joiner/leaver, salary advance recovery, labour cost allocated to projects via timesheets

F11 Leave request
    S41 request -> manager approves (S03) -> balance updated -> blocks attendance/payroll days
    happy path clicks: 4
    edge: insufficient balance, overlapping request, public holiday inside range

F12 Handover and close project
    S17 snag list cleared -> handover checklist + client sign-off (e-sign) -> final invoice + retention release (F06) -> project Done -> final profitability locked (S11, S43)
    happy path clicks: ~8
    edge: defects-liability period (retention held N months), outstanding vendor bills block closing

F13 Owner reviews the business
    S02 dashboard -> S43 analytics -> filter by project / PM / period -> drill to source documents -> export
    happy path clicks: 3
    edge: no data yet, cost posted to wrong project (reallocate)
```

## Components

| component | variants | states | used on |
| --- | --- | --- | --- |
| Button | primary, secondary, ghost, danger, icon | default, hover, focus, disabled, loading | all |
| Status bar / workflow header | linear stages with current highlighted, action buttons on the right | per document state | S09, S19, S21, S25, S29, S31, S32, S37, S41, S42 |
| Smart button | count + label linking to related records | zero, n | S11, S21, S31, S05 |
| Form with tabs | sheet layout, tabs, required fields | view, edit, readonly (locked), invalid | all forms |
| Editable line table | grouped sections, inline edit, add line, drag reorder, per-line totals, footer totals | empty, editing, error | S07, S09, S21, S29, S31 |
| Data table / list | sortable, selectable, grouped, sticky header, pagination | empty, loading, filled | all lists |
| Kanban board | columns by stage, drag cards, fold column | empty column, filled | S04, S10, S13 |
| Gantt | bars, dependencies, today line | empty, filled, late | S13 |
| Search bar with filters & group-by | chips, saved filters, favourites | empty, active filters | all lists |
| Stat tile | value, delta, sparkline | loading, filled | S02, S11, S20, S26, S43 |
| Budget progress bar | budget vs committed vs actual | under, near, over | S11, S12 |
| Chart | bar, line, pie, stacked | empty, filled | S02, S43 |
| Pivot table | rows/cols/measures, expand, export | empty, filled | S43 |
| Chatter / activity log | messages, notes, activities, attachments, audit trail | empty, filled | all documents |
| Approval card | requester, amount, reason, approve/refuse with comment | pending, approved, refused | S03 |
| File upload / photo grid | drag-drop, camera on mobile, preview | empty, uploading, error | S06, S15, S17, S18, S25, S37 |
| Document (PDF) preview | quote/invoice/PO layout, print, download | rendering, ready | S09, S21, S31 |
| E-signature panel | signers, order, sign field | sent, signed, expired | S09, S16, S17 |
| Date / date-range picker | single, range, period presets | default, invalid | many |
| Many-to-one lookup (select) | search, create-new inline | empty, selected, no match | all forms |
| Modal / dialog | confirm, wizard (create invoice, register payment) | open, submitting | many |
| Toast | success, error, info | — | all |
| Sidebar nav | modules grouped, collapsible, role-filtered | collapsed, expanded | all |
| Kiosk check-in | big button, PIN pad, badge scan | ready, checked in, error | S39 |

## Inferred data model

```
Company        id, name, tax_id, currency, fiscal_year_start, address, logo
               evidence: src 16 (multi-company, currency), S44   confidence: high
User / Role    id, employee_id, email, role (admin, owner, PM, site engineer, purchase, stores, accounts, HR), active
               evidence: src 16 (accountant access), S44           confidence: medium
Partner        id, type (client | vendor | subcontractor | both), name, phone, email, address, tax_id, bank, payment_terms
               evidence: src 7, 17, 18                              confidence: high
Lead           id, client_id, site_address, scope, est_budget, source, stage, lost_reason, owner_id
               evidence: S04-S05 pattern, src 13                    confidence: medium
Measurement    id, lead_id | project_id, area, length, width, height, unit, photos
               evidence: src: domain                                confidence: guess
RateItem       id, code, name, unit, material_rate, labour_rate, subcontract_rate, overhead_pct, category
               evidence: src: domain, src 7 (vendor pricelist)       confidence: medium
Estimate (BOQ) id, lead_id, version, status (draft | approved | superseded), margin_pct, totals
BOQLine        id, estimate_id, section, rate_item_id, description, qty, unit, material_cost, labour_cost, subcontract_cost, overhead, sell_price, cost_head
               evidence: src: domain, src 13 (margins, sections)     confidence: medium
Quotation      id, estimate_id, client_id, version, status (draft | sent | signed | expired | cancelled), valid_until, terms, signed_at
PaymentScheduleLine  id, quotation_id, name, pct | amount, trigger (advance | milestone | progress), milestone_id
               evidence: src 13, 14, 15, 30                          confidence: high
Project        id, code, name, client_id, quotation_id, analytic_account_id, pm_id, site_address, start, end, contract_value, status (on track | at risk | off track | on hold | done)
               evidence: src 1, 2, 3                                 confidence: high
AnalyticAccount id, project_id, plan (project | department)
AnalyticLine   id, analytic_account_id, source_type, source_id, amount, cost_head, date
               evidence: src 3, 19 (every cost posts here)           confidence: high
BudgetLine     id, project_id, cost_head, planned, committed (computed), actual (computed)
               evidence: src 2, 20                                    confidence: high
Milestone      id, project_id, name, deadline, reached, amount, invoiced
               evidence: src 2, 14                                    confidence: high
Task           id, project_id, parent_id, milestone_id, stage_id, status (in progress | changes requested | approved | done | cancelled), assignee_ids, deadline, depends_on_ids, planned_hours
               evidence: src 1, 4                                     confidence: high
ProjectUpdate  id, project_id, status, progress_pct, notes, date
               evidence: src 2                                        confidence: high
DailyReport    id, project_id, date, work_done, weather, issues, status, manpower (json: trade, count), photos
               evidence: src: domain, src 6 (worksheets)              confidence: guess
VariationOrder id, project_id, number, description, lines (BOQ-like), amount (+/-), status (draft | sent | approved | rejected), signed_at
               evidence: src: domain                                  confidence: medium
Snag           id, project_id, area, description, photo, owner_id, status (open | fixed | verified)
               evidence: src: domain                                  confidence: medium
Document       id, folder_id, project_id, name, file, version, tags, shared_link
               evidence: src 29                                       confidence: high
Product        id, name, type (stock | consumable | service), unit, category, cost, vendor_prices
               evidence: src 7, 12                                    confidence: high
MaterialRequest id, project_id, requested_by, needed_by, status (draft | submitted | approved | partly ordered | ordered | rejected)
MRLine         id, mr_id, product_id, boq_line_id, qty
               evidence: src: domain, src 7 (reordering)              confidence: medium
PurchaseOrder  id, vendor_id, project_id, mr_id, agreement_id, state (draft | sent | to approve | purchase | done/locked | cancel), bill_control (ordered | received), billing_status
POLine         id, po_id, product_id, qty, price, tax_ids, qty_received, qty_billed, analytic_distribution
               evidence: src 7, 8, 9, 11                              confidence: high
PurchaseAgreement id, vendor_id, type (blanket), start, end, state (draft | confirmed | done), lines
               evidence: src 10                                       confidence: high
Location       id, name, type (warehouse | site | scrap | vendor | customer), project_id
StockMove      id, product_id, qty, from_location, to_location, project_id, picking_id, state (draft | ready | done | cancel), unit_cost
               evidence: src 12, 3 (materials cost on validated moves)  confidence: high
WorkOrder      id, subcontractor_id, project_id, lines (rate_item, qty, rate), retention_pct, advance, state
SubconBill     id, work_order_id, period, lines (measured_qty), gross, advance_recovery, retention, net, state
               evidence: src: domain                                  confidence: medium
Account        id, code, name, type (asset | liability | equity | income | expense), reconcile
Journal        id, name, type (sale | purchase | bank | cash | general)
Move (invoice/bill/entry)  id, type (out_invoice | out_refund | in_invoice | in_refund | entry), partner_id, project_id, state (draft | posted | cancel), payment_state (not paid | in payment | partial | paid), due_date, should_be_paid (yes | no | exception)
MoveLine       id, move_id, account_id, debit, credit, tax_ids, analytic_distribution, reconciled
               evidence: src 16, 17, 18, 9                            confidence: high
Payment        id, partner_id, journal_id, amount, date, state, reconciled_move_ids
BankStatementLine id, journal_id, date, amount, label, matched_payment_id
               evidence: src 16                                       confidence: high
Tax            id, name, rate (5 | 0 | exempt), type (sale | purchase), reverse_charge
               evidence: src 16, 33                                   confidence: high
EInvoice       id, move_id, asp_reference, status (pending | submitted | cleared | rejected), payload, response, sent_at
               evidence: src 35-36                                    confidence: medium (depends on the chosen ASP's API)
Expense        id, employee_id, project_id, category_id, amount, receipt, report_id, state (draft | reported | approved | done | refused)
ExpenseReport  id, employee_id, state (to submit | submitted | approved | posted | done | refused)
               evidence: src 21, 22                                   confidence: high
Employee       id, name, department_id, job, manager_id, type (staff | site labour | contractor), cost_per_hour, contract_id, documents
Contract       id, employee_id, wage, structure_id, start, end, state
Attendance     id, employee_id, check_in, check_out, project_id, overtime
Timesheet      id, employee_id, project_id, task_id, date, hours, cost (hours × cost_per_hour)
LeaveType / Allocation / LeaveRequest  id, employee_id, type_id, from, to, days, state (to approve | approved | refused | cancelled)
Payslip / PayslipBatch  id, employee_id, period, lines (rule, amount), state (draft | waiting | done | paid | cancel)
               evidence: src 23-27, 5, 34 (UAE: gratuity, provisions, WPS, sick leave tiers)   confidence: high
EmployeeDocument id, employee_id, type (passport | residence visa | Emirates ID | labour card | medical insurance), number, issue_date, expiry_date, file
               evidence: src: domain                                  confidence: medium
Permit         id, project_id, authority (landlord/developer | Dubai Municipality | Civil Defence | DEWA | free zone), reference, status (to apply | applied | approved | expired), fee, expiry_date, documents
               evidence: src: domain                                  confidence: medium
ApprovalRule   id, document_type, condition (amount > x, over-budget), approver_role, sequence
               evidence: src 22, 26, 8 (to approve) — approvals page 404   confidence: medium
AuditLog       id, user_id, model, record_id, action, before, after, at
               evidence: chatter on every doc (src 1, 17)             confidence: medium
```

Relationships: Partner 1-n Lead, Lead 1-n Estimate, Estimate 1-n BOQLine,
Estimate 1-1 Quotation (versioned), Quotation 1-1 Project, Project 1-1
AnalyticAccount, Project 1-n (Task, Milestone, BudgetLine, DailyReport,
VariationOrder, Snag, Document, MaterialRequest, PurchaseOrder, WorkOrder,
Move, Expense, Timesheet, StockMove). PurchaseOrder 1-n StockMove (receipts)
and 1-n Move (bills). Move 1-n MoveLine, MoveLine n-1 Account, and
MoveLine → AnalyticLine. Employee 1-n (Attendance, Timesheet, LeaveRequest,
Payslip, Expense).

The rule the whole ERP rests on: **every** cost document (PO bill, stock
issue, subcontract bill, expense, timesheet, payslip share) carries a
`project_id`, which writes an AnalyticLine against a cost head. Profitability,
budget vs actual and analytics all read from those analytic lines.

## Feature matrix

See `features.csv`. That is 126 rows: must 68, should 37, could 14, skip 7.

## UAE requirements (Dubai)

Rows 33-34 come from Odoo's docs. Rows 35-37 are secondary sources and
change often, so **confirm them with your accountant or tax agent before the
build.** None of this is tax advice.

**VAT (FTA)**
- Standard rate 5%, plus zero-rated and exempt codes. Tax invoices show the
  company TRN, the client TRN and VAT on every line, in English, Arabic or
  both (src 33).
- Reverse charge on imported materials and services.
- A VAT return report shaped like the FTA return, exported for filing on
  EmaraTax. The ERP doesn't file it.

**E-invoicing (mandatory, through an Accredited Service Provider)**
- Businesses with revenue of AED 50M or more had to appoint an ASP by
  30 Oct 2026 and go live on **1 Jan 2027**. Everyone else appoints by
  31 Mar 2027 and goes live on **1 Jul 2027** (src 35-36).
- The ERP produces structured invoices and credit notes and sends them to the
  chosen ASP's API. It stores the clearance status and ID the ASP returns.
- The ERP can't **be** the ASP. That is an accredited third party.
- This moves from "out of scope" to **must**. Every client invoice and
  credit note depends on it, so it has to be in place before your go-live date.

**Corporate tax**
- 0% on taxable income up to AED 375,000 and 9% above it. You have to
  register and file even under the threshold, within 9 months of year end on
  EmaraTax (src 37).
- The ERP needs clean year-end accounts and a tax adjustments worksheet
  (non-deductible expenses and similar). Filing itself stays manual.

**No withholding tax.** The UAE doesn't apply withholding tax, so that row is now `skip`.

**Payroll (UAE labour law, src 34)**
- **WPS:** salaries are paid through the Wages Protection System. The ERP
  generates the WPS salary file (SIF) per batch, using the employer ID, the
  salaries bank account and each employee's ID and IBAN.
- **End-of-service gratuity:** nothing in the first year. Years 1 to 5 earn
  21 days of basic pay per year; after 5 years it is 30 days per year. Daily
  basic is monthly basic ÷ 30, or a daily rate set on the contract. Calculated
  when an employee leaves, with a separate end-of-service payslip.
- **Monthly provisions:** the gratuity provision and annual leave provision
  are booked every month as company liabilities. They don't appear on the
  employee's payslip.
- **Sick leave:** 15 days fully paid, then 30 days at 50%, then 45 days unpaid.
- **Unpaid leave:** deducted from pay. Annual leave balance is settled when an employee leaves.
- **Overtime** is added as work entries.
- **Social insurance applies only to UAE and GCC nationals.** For a company
  outside Abu Dhabi (so Dubai), the employer pays 12.5% and the employee 5%
  of basic plus allowances. **DEWS** applies only to DIFC companies.
- **Allowances** such as housing, transport and site allowance are set on
  the contract and pass through to the WPS file.

**HR document expiry (src: domain)**
Track expiry dates and send alerts for passports, residence visas, Emirates
IDs, labour cards and work permits, medical insurance, and trade and
contractor licences. In the UAE this is a daily HR job.

**Project permits (src: domain)**
Dubai fit-outs need approvals before work starts: the landlord or
master-developer fit-out NOC, Dubai Municipality or free-zone authority
permits, Dubai Civil Defence for fire and life safety, and DEWA for power.
Each project gets a permits checklist, with documents, fees and expiry,
before it can move to "on site".

**Currency**
AED is the base currency. USD, EUR and CNY are common for imported
furniture and materials, using Central Bank of the UAE exchange rates (src 33).

## Out of scope (cannot or should not be cloned)

- **Design work.** Moodboards, renders, product selection and space planning, as you asked.
- **Government filing itself.** VAT and corporate tax returns go through
  EmaraTax, WPS through your bank or exchange house, and e-invoices through
  the ASP you appoint. The ERP produces the files and the ASP integration.
  It doesn't file anything with government portals directly.
- **Bank feeds.** Odoo uses third-party aggregators for these (Ponto, Basiq).
  Start with statement file import (CSV/OFX). A live feed needs your bank's
  own API and an agreement with them.
- **Odoo's app store, IAP credits and partner network.** These aren't features you can rebuild.
- **Manufacturing, POS, eCommerce, marketplace connectors and fleet.** You didn't ask for them.
- **Odoo's code, branding, report layouts and wording.** Clean-room rule: rebuild the behaviour only.

## Size

- **Size: XL.** One build would take more than a quarter, so this needs rescoping.
- **Counts:** 44 screens, 13 flows, about 43 entities.

The hard parts:

1. **Double-entry accounting.** Every document must post balanced journal
   entries: invoices, bills, payments, stock valuation and payroll.
   Reconciliation and period locks have to be correct, and an accountant
   should review the design.
2. **Project costing everywhere.** Analytic distribution has to work on every
   cost document. Committed cost (open POs and work orders) has to show
   separately from actual cost, so budget vs actual can be trusted.
3. **UAE compliance.** That means 5% VAT with bilingual tax invoices,
   **e-invoicing through an ASP** (live 1 Jan 2027 or 1 Jul 2027, depending
   on revenue), WPS salary files, gratuity, and the leave and gratuity
   provisions. The e-invoicing date sets the deadline for the whole build.
4. **Configurable approvals.** Rules by amount, role and over-budget, used by
   MR, PO, VO, expense, leave and subcontract bills.
5. **Inventory with project sites as locations.** Stock valuation, partial
   receipts and backorders, plus returns from site.
6. **Site use on mobile.** The DPR, material requests, attendance and photos
   are used on site, and they need to work with a poor connection.

A phased plan that keeps each phase shippable:

- **Phase 1 (size L, the core loop).** S01-S15, S17-S22, S24-S27, S30-S31,
  S33, S37, S40, S43 (project dashboards only) and S44. Leads, BOQ and quote,
  projects with budgets, the DPR, material requests, RFQ/PO, GRN, stock to
  site, client billing (advance, milestone, progress), receipts, expenses,
  timesheets and project profitability.
  Phase 1 also includes UAE VAT on quotes and invoices, bilingual tax
  invoices, the project permits checklist, and employee document expiry.
- **Phase 2 (size M, money).** Full accounting: S32 with 3-way matching, S34,
  S35, S36, the VAT return export, the corporate tax worksheet, **ASP
  e-invoicing**, subcontractor work orders and bills (S28-S29), retention,
  and variation orders.
- **Phase 3 (size M, people).** Employees, attendance kiosk, leave and UAE
  payroll with WPS files, gratuity and provisions (S38, S39, S41, S42), plus
  the full analytics hub.

**Timing.** E-invoicing has a legal deadline. If you'll be invoicing from the
ERP by your go-live date (1 Jan 2027 for revenue of AED 50M or more,
otherwise 1 Jul 2027), the ASP integration has to be ready by then. Until it
is, keep billing in your current invoicing system.
