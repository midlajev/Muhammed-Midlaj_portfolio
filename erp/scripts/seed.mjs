// Demo data for local development. Every name here is made up.
// Users all have the password "demo1234" (dev only).
import { randomBytes, scryptSync } from "node:crypto";
import postgres from "postgres";
import { loadEnv } from "./env.mjs";

loadEnv();
const sql = postgres(process.env.DATABASE_URL, { onnotice: () => {} });
const C = "00000000-0000-0000-0000-000000000001";
const aed = (n) => Math.round(n * 100); // AED -> fils

function hashPassword(pw) {
  const salt = randomBytes(16);
  return `scrypt$${salt.toString("hex")}$${scryptSync(pw, salt, 64).toString("hex")}`;
}

try {
  const [{ n }] = await sql`select count(*)::int as n from companies`;
  if (n > 0) {
    console.log("seed: already seeded, skipping (use npm run db:reset)");
    process.exit(0);
  }

  await sql.begin(async (tx) => {
    await tx`insert into companies (id, name, name_ar, trn, trade_licence_no, trade_licence_expiry, emirate, address)
             values (${C}, 'Demo Interiors LLC', 'ديمو للديكور ذ.م.م', '100000000000003', 'DED-000000',
                     '2027-06-30', 'Dubai', ${tx.json({ line1: 'Office 101, Al Quoz Industrial 3', city: 'Dubai', country: 'AE' })})`;
    await tx`insert into fiscal_locks (company_id) values (${C})`;

    const users = [
      ["owner@demo.local", "Owner Demo", "owner"],
      ["admin@demo.local", "Admin Demo", "admin"],
      ["pm@demo.local", "Project Manager Demo", "project_manager"],
      ["site@demo.local", "Site Engineer Demo", "site_engineer"],
      ["purchase@demo.local", "Purchase Officer Demo", "purchase"],
      ["stores@demo.local", "Storekeeper Demo", "stores"],
      ["accounts@demo.local", "Accountant Demo", "accounts"],
      ["hr@demo.local", "HR Officer Demo", "hr"],
    ];
    for (const [email, name, role] of users) {
      const [u] = await tx`insert into users (company_id, email, full_name, role) values (${C}, ${email}, ${name}, ${role}) returning id`;
      await tx`insert into local_credentials (user_id, password_hash) values (${u.id}, ${hashPassword("demo1234")})`;
    }

    // A starter chart of accounts. Your accountant replaces this before go-live.
    const accounts = [
      ["1010", "Bank - current account", "asset", "bank", false],
      ["1020", "Cash on hand", "asset", "cash", false],
      ["1100", "Trade receivables", "asset", "receivable", true],
      ["1150", "Retention receivable", "asset", "receivable", true],
      ["1200", "Inventory - main store", "asset", "inventory", false],
      ["1300", "VAT recoverable (input)", "asset", "vat", false],
      ["1400", "Advances to suppliers", "asset", null, true],
      ["2010", "Trade payables", "liability", "payable", true],
      ["2050", "Goods received not invoiced", "liability", "clearing", true],
      ["2100", "VAT payable (output)", "liability", "vat", false],
      ["2200", "Advances from customers", "liability", null, true],
      ["2300", "End of service provision", "liability", "provision", false],
      ["3000", "Share capital", "equity", null, false],
      ["3900", "Retained earnings", "equity", null, false],
      ["4000", "Contract revenue", "income", null, false],
      ["5000", "Project costs - materials", "expense", null, false],
      ["5100", "Project costs - labour", "expense", null, false],
      ["5200", "Project costs - subcontract", "expense", null, false],
      ["5900", "Project costs - overheads", "expense", null, false],
      ["6000", "Salaries and wages", "expense", null, false],
      ["6100", "Office rent", "expense", null, false],
    ];
    const acc = {};
    for (const [code, name, type, subtype, reconcile] of accounts) {
      const [a] = await tx`insert into accounts (company_id, code, name, type, subtype, reconcile)
                           values (${C}, ${code}, ${name}, ${type}, ${subtype}, ${reconcile}) returning id`;
      acc[code] = a.id;
    }

    const journals = [
      ["INV", "Customer invoices", "sale", "4000"],
      ["BILL", "Vendor bills", "purchase", "5000"],
      ["BNK1", "Bank", "bank", "1010"],
      ["CSH", "Cash", "cash", "1020"],
      ["MISC", "Miscellaneous", "general", null],
      ["STK", "Stock valuation", "general", null],
      ["PAY", "Payroll", "payroll", null],
    ];
    for (const [code, name, type, def] of journals) {
      await tx`insert into journals (company_id, code, name, type, default_account_id)
               values (${C}, ${code}, ${name}, ${type}, ${def ? acc[def] : null})`;
    }

    const taxes = [
      ["VAT 5%", "sale", 5, "standard", "2100", "1a"],
      ["Zero rated", "sale", 0, "zero", null, "4"],
      ["Exempt", "sale", 0, "exempt", null, "5"],
      ["VAT 5% (purchase)", "purchase", 5, "standard", "1300", "9"],
      ["Reverse charge 5%", "purchase", 5, "reverse_charge", "2100", "3"],
    ];
    const tax = {};
    for (const [name, scope, rate, kind, account, box] of taxes) {
      const [t] = await tx`insert into taxes (company_id, name, scope, rate, kind, account_id, vat_return_box)
                           values (${C}, ${name}, ${scope}, ${rate}, ${kind}, ${account ? acc[account] : null}, ${box}) returning id`;
      tax[name] = t.id;
    }

    for (const year of [2026, 2027]) {
      for (const t of ["INV", "CRN", "BILL", "PO", "RFQ", "MR", "VO", "WO", "QT", "PAY", "JV", "EXP", "GRN", "ISS", "PRJ"]) {
        await tx`insert into doc_sequences (company_id, doc_type, year, prefix) values (${C}, ${t}, ${year}, ${t})`;
      }
    }

    const partners = [
      { name: "Palm Residence Owners (demo)", is_client: true, trn: "100200300400003" },
      { name: "Marina Office Tower Tenant (demo)", is_client: true, trn: "100200300500003" },
      { name: "Private client - Villa 12 (demo)", is_client: true },
      { name: "Gulf Timber Supplies (demo)", is_vendor: true, trn: "100300400500003" },
      { name: "Emirates Gypsum Trading (demo)", is_vendor: true, trn: "100300400600003" },
      { name: "Desert Tiles & Stone (demo)", is_vendor: true, trn: "100300400700003" },
      { name: "Al Noor Painting Works (demo)", is_subcontractor: true },
      { name: "Skyline MEP Contracting (demo)", is_subcontractor: true, is_vendor: true },
    ];
    for (const p of partners) {
      await tx`insert into partners (company_id, name, is_client, is_vendor, is_subcontractor, trn)
               values (${C}, ${p.name}, ${!!p.is_client}, ${!!p.is_vendor}, ${!!p.is_subcontractor}, ${p.trn ?? null})`;
    }

    const products = [
      ["MDF-18", "MDF board 18 mm", "sheet", "Board", 95],
      ["PLY-18", "Marine plywood 18 mm", "sheet", "Board", 160],
      ["LAM-HPL", "HPL laminate sheet", "sheet", "Board", 120],
      ["GYP-125", "Gypsum board 12.5 mm", "sheet", "Gypsum", 28],
      ["GYP-CH", "Ceiling channel 3 m", "nos", "Gypsum", 9.5],
      ["TIL-6060", "Porcelain tile 60x60", "m2", "Flooring", 55],
      ["ADH-25", "Tile adhesive 25 kg", "bag", "Flooring", 32],
      ["PNT-EMU", "Emulsion paint", "ltr", "Paint", 18],
      ["HNG-SC", "Soft-close hinge", "set", "Hardware", 14],
      ["LED-DL", "LED downlight 12 W", "nos", "Electrical", 38],
    ];
    const prod = {};
    for (const [sku, name, uom, category, cost] of products) {
      const [p] = await tx`insert into products (company_id, sku, name, type, uom, category, standard_cost, purchase_tax_id, expense_account_id)
                           values (${C}, ${sku}, ${name}, 'stock', ${uom}, ${category}, ${aed(cost)}, ${tax["VAT 5% (purchase)"]}, ${acc["5000"]}) returning id`;
      prod[sku] = p.id;
    }

    const rates = [
      ["GC-01", "Gypsum false ceiling, plain, painted", "m2", "Ceiling", 38, 22, 0, 10, "GYP-125"],
      ["GP-01", "Gypsum partition, double board", "m2", "Partitions", 62, 30, 0, 10, "GYP-125"],
      ["FL-01", "Porcelain floor tiling 60x60 incl. adhesive", "m2", "Flooring", 70, 25, 0, 8, "TIL-6060"],
      ["PT-01", "Wall painting, 1 primer + 2 coats emulsion", "m2", "Painting", 6, 0, 12, 5, "PNT-EMU"],
      ["JN-01", "Wardrobe, MDF carcass, HPL finish", "rm", "Joinery", 650, 300, 0, 12, "MDF-18"],
      ["JN-02", "Kitchen base cabinet, marine ply", "rm", "Joinery", 900, 380, 0, 12, "PLY-18"],
      ["EL-01", "LED downlight point incl. wiring", "nos", "Electrical", 45, 0, 40, 8, "LED-DL"],
      ["PM-01", "Preliminaries and site protection", "ls", "General", 0, 1500, 0, 0, null],
    ];
    for (const [code, name, uom, category, m, l, s, oh, sku] of rates) {
      await tx`insert into rate_items (company_id, code, name, uom, category, material_rate, labour_rate, subcontract_rate, overhead_pct, product_id)
               values (${C}, ${code}, ${name}, ${uom}, ${category}, ${aed(m)}, ${aed(l)}, ${aed(s)}, ${oh}, ${sku ? prod[sku] : null})`;
    }

    for (const [name, type] of [["Main store - Al Quoz", "warehouse"], ["Vendors", "vendor"], ["Customers", "customer"], ["Scrap", "scrap"]]) {
      await tx`insert into locations (company_id, name, type) values (${C}, ${name}, ${type})`;
    }

    const [pm] = await tx`select id from users where email = 'pm@demo.local'`;
    const [client] = await tx`select id from partners where name like 'Private client%'`;
    await tx`insert into leads (company_id, client_id, title, contact_name, contact_phone, site_address, scope, est_budget, source, stage, owner_id) values
      (${C}, ${client.id}, 'Villa 12 - full interior fit-out', 'Villa owner', '+971 50 000 0000', 'Villa 12, Arabian Ranches', 'Ceilings, flooring, joinery, painting', ${aed(450000)}, 'Referral', 'site_visit', ${pm.id}),
      (${C}, null, 'Office floor refurbishment, Business Bay', 'Facilities manager', '+971 55 000 0000', 'Business Bay', 'Partitions, ceilings, lighting', ${aed(800000)}, 'Website', 'new', ${pm.id})`;
  });
  console.log("seed: done. Sign in with pm@demo.local / demo1234 (see README for all roles)");
} finally {
  await sql.end();
}
