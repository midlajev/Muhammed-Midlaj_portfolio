# Build log

App: `erp/` (Next.js 15.5.9, Postgres 16). Milestone 1, the vertical slice from
`architecture.md`, is done. An end-to-end test (`npm run e2e` in `erp/`) passes
21/21 checks, on two runs in a row. Screenshots are in `replica/clone-screens/`.

| ID | date | status | what's missing | harder than expected |
| --- | --- | --- | --- | --- |
| S01 Login | 2026-11-15 | partial | password reset; Supabase Auth replaces the dev email + password login before go-live | — |
| S02 Dashboard | 2026-11-15 | done | charts; overdue uses the database date, not the Dubai date | — |
| S04 Leads | 2026-11-15 | partial | kanban view, search and filters | — |
| S05 Lead | 2026-11-15 | partial | editing lead details after creation, activities | — |
| S07 BOQ estimate | 2026-11-15 | done | import from Excel, drag to reorder | Save-and-approve needed an explicit intent field; the clicked button's value didn't reach the action reliably |
| S09 Quotation | 2026-11-15 | partial | editable payment schedule, email to client, client sign link | Status buttons hung the page (see below) |
| S10 Projects | 2026-11-15 | done | filters | — |
| S11 Project / S12 Budget | 2026-11-15 | done | tasks, updates, documents tabs | Grid cards grew to the width of their tables on phones; fixed with min-w-0 on Card |
| S19 Material requests | 2026-11-15 | partial | link lines to BOQ items, over-BOQ warning (needs unit conversion: m2 of ceiling vs sheets of board) | Bigger than it looked: the over-BOQ check needs a material take-off per rate item |
| S20/S21 Purchase orders | 2026-11-15 | partial | RFQs to several vendors, comparison (S22), amount-based approval, PO PDF | — |
| S25 Goods receipt | 2026-11-15 | partial | receipt into the main store, rejected quantities, backorder document | — |
| S26 Stock | 2026-11-15 | done | filters, low-stock alerts | — |
| S30/S31 Invoices | 2026-11-15 | partial | milestone and progress invoices with advance deduction and retention, credit notes, payments, e-invoice submission | — |
| S35 Journal | 2026-11-15 | partial | manual entries, filters | — |
| all other screens | — | placeholder | route exists, shows "planned but not built yet" | — |

## Decisions and deviations from architecture.md

- **Data access uses postgres.js with hand-written SQL, not Drizzle.** The
  schema is hand-written SQL and every query is scoped by hand
  (`lib/data/common.ts`). Drizzle can be added later by introspecting the
  schema; no screen code would change.
- **Login is a local email + password with database sessions**
  (`db/migrations/0002_dev_auth.sql`). Only `lib/auth.ts` changes when moving to Supabase Auth.
- **No route-level `loading.tsx`.** With it, about 1 in 3 form actions that
  refresh the page never finished on the client: the database was updated,
  but the page stayed on "Saving…". It was reproduced in isolation, 2 stuck
  in 6 with it and 0 in 23 without. Pages currently show no skeleton while
  navigating. Add Suspense around slow sections inside pages if needed.
- **Status changes redirect back with `?done=…`** (post-redirect-get) and show
  a confirmation message. That's more robust than refreshing in place when
  the form that was submitted disappears after the change.
- **Next.js is pinned to 15.5.9.** I started on 15.5.29, which was published
  under npm's `backport` tag less than two weeks ago, and moved off it.
- **Goods delivered to a site become project cost on receipt.** The entry is
  Dr 5000 / Cr 2050 goods received not invoiced. The vendor bill (milestone 3)
  will clear 2050, not hit project cost again. `project_committed` was
  corrected to subtract `max(received, billed)`, so nothing is counted twice.
- **Advance invoices credit 2200 Advances from customers, not revenue,** and
  charge 5% VAT on the advance. Have your accountant confirm this before go-live.
- **Placeholder design tokens** in `erp/app/globals.css`, with light and dark themes. `/replica-design` hasn't run yet.

## Next

Milestone 2, the must-haves (see architecture.md, "Build order"). Start with:
the approvals inbox and rules (S03, S44), tasks (S13/S14), DPR (S15), the
permits checklist UI, RFQ comparison (S22), milestone/progress invoicing with
advance deduction and retention, and receipts (S33).
