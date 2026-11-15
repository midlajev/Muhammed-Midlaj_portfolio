# Interiors ERP

Project-based ERP for an interiors fit-out company in Dubai: leads and BOQ
estimates, quotations, projects with budgets, material requests, purchase
orders, goods receipt at site, stock, and bilingual UAE tax invoices.

The plan behind it is in `../replica/`: recon, architecture, schema, feature
matrix and build log.

## Run it locally

You need Node 22 and Postgres 15 or newer.

```bash
cd erp
npm install
echo "DATABASE_URL=postgres://postgres@127.0.0.1:5432/erp" > .env.local   # your Postgres
npm run db:migrate      # applies db/migrations/*.sql
npm run db:seed         # demo company, users, chart of accounts, VAT, products, rates
npm run dev             # http://localhost:3000
```

Demo sign-ins use the password `demo1234`:

| email | role |
| --- | --- |
| owner@demo.local | Owner (sees everything) |
| pm@demo.local | Project manager |
| site@demo.local | Site engineer (only projects they're added to) |
| purchase@demo.local | Purchase |
| stores@demo.local | Stores |
| accounts@demo.local | Accounts |

`npm run db:reset` wipes the database and reseeds it (development only).
Restart the app after a reset.

## Try the core flow

1. **As `pm@`:** Leads → New lead → Start BOQ estimate → add rate items → Save and approve.
2. Create quotation → Mark as sent → Record signature → Create project.
3. On the project, choose Request materials → Submit → Approve.
4. **As `purchase@`:** open the request → Create draft PO → Confirm order.
5. **As `stores@`:** Purchase orders → Receive goods. The cost lands on the project.
6. **As `pm@`:** on the project, choose Invoice advance.
7. **As `accounts@`:** Post invoice → Print / PDF (bilingual tax invoice).

## Test

```bash
npm run build && npm start &      # production server on :3000
npm run e2e                       # drives the flow above across roles, checks the ledger
```

The test saves screenshots to `../replica/clone-screens/`.

## Before go-live (not done yet)

- **Login:** replace the dev login with Supabase Auth (`lib/auth.ts` only).
- **Accounting:** your accountant reviews the chart of accounts, the posting
  rules (`lib/data/procurement.ts`, `lib/data/invoicing.ts`) and VAT treatment.
- **E-invoicing:** connect your Accredited Service Provider. Posted invoices
  are already queued in the `einvoices` table.
- **Hosting:** Vercel plus Supabase (or AWS UAE if data must stay in the
  UAE). See `../replica/architecture.md`.
