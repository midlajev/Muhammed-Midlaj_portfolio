import type { Action } from "./permissions";

// Every screen from replica/recon.md, with its route. `built: false` screens
// render a placeholder page so navigation and links work from day one.
export type Screen = {
  id: string;
  title: string;
  path: string;
  group: "Overview" | "Sales" | "Projects" | "Procurement" | "Stores" | "Subcontract" | "Accounting" | "People" | "Insights" | "Admin";
  nav?: boolean;             // shown in the sidebar
  built: boolean;
  perm: Action;
  summary: string;
};

export const SCREENS: Screen[] = [
  { id: "S02", title: "Dashboard", path: "/", group: "Overview", nav: true, built: true, perm: "dashboard.view", summary: "Key numbers and what needs your attention." },
  { id: "S03", title: "Approvals", path: "/approvals", group: "Overview", nav: true, built: false, perm: "dashboard.view", summary: "Everything waiting for your decision in one list." },
  { id: "S04", title: "Leads", path: "/leads", group: "Sales", nav: true, built: true, perm: "lead.view", summary: "Enquiries by stage." },
  { id: "S05", title: "Lead", path: "/leads/[id]", group: "Sales", built: true, perm: "lead.view", summary: "Client, site, scope and estimates." },
  { id: "S06", title: "Site measurements", path: "/leads/[id]/measurements", group: "Sales", built: false, perm: "lead.edit", summary: "Rooms and dimensions with photos." },
  { id: "S07", title: "BOQ estimate", path: "/estimates/[id]", group: "Sales", built: true, perm: "lead.view", summary: "Sections, items, rates and margin." },
  { id: "S08", title: "Rate library", path: "/settings/rates", group: "Sales", nav: true, built: false, perm: "estimate.edit", summary: "Standard material, labour and subcontract rates." },
  { id: "S09", title: "Quotation", path: "/quotations/[id]", group: "Sales", built: true, perm: "lead.view", summary: "Client quote with payment schedule." },
  { id: "S10", title: "Projects", path: "/projects", group: "Projects", nav: true, built: true, perm: "project.view", summary: "All projects you can see." },
  { id: "S11", title: "Project", path: "/projects/[id]", group: "Projects", built: true, perm: "project.view", summary: "Budget, committed, actual and billing." },
  { id: "S12", title: "Project budget", path: "/projects/[id]#budget", group: "Projects", built: true, perm: "project.view", summary: "Budget by cost head." },
  { id: "S13", title: "Tasks", path: "/projects/[id]/tasks", group: "Projects", built: false, perm: "project.view", summary: "Work packages by stage." },
  { id: "S14", title: "Task", path: "/tasks/[id]", group: "Projects", built: false, perm: "project.view", summary: "Task details." },
  { id: "S15", title: "Daily progress reports", path: "/projects/[id]/dpr", group: "Projects", built: false, perm: "project.view", summary: "Daily site reports." },
  { id: "S16", title: "Variation orders", path: "/projects/[id]/variations", group: "Projects", built: false, perm: "project.view", summary: "Client-approved changes." },
  { id: "S17", title: "Snags and handover", path: "/projects/[id]/snags", group: "Projects", built: false, perm: "project.view", summary: "Defects and handover checklist." },
  { id: "S18", title: "Project documents", path: "/projects/[id]/documents", group: "Projects", built: false, perm: "project.view", summary: "Drawings, approvals and contracts." },
  { id: "S19", title: "Material requests", path: "/procurement/requests", group: "Procurement", nav: true, built: true, perm: "project.view", summary: "Site requests for materials." },
  { id: "S20", title: "Purchase orders", path: "/purchase", group: "Procurement", nav: true, built: true, perm: "po.view", summary: "RFQs and purchase orders." },
  { id: "S21", title: "Purchase order", path: "/purchase/[id]", group: "Procurement", built: true, perm: "po.view", summary: "Vendor, lines, confirm and receive." },
  { id: "S22", title: "Quote comparison", path: "/purchase/compare/[group]", group: "Procurement", built: false, perm: "po.view", summary: "Compare vendor quotes line by line." },
  { id: "S23", title: "Rate contracts", path: "/purchase/agreements", group: "Procurement", built: false, perm: "po.view", summary: "Agreed vendor rates for a period." },
  { id: "S24", title: "Vendors", path: "/vendors", group: "Procurement", nav: true, built: false, perm: "po.view", summary: "Vendor and subcontractor master." },
  { id: "S25", title: "Goods receipt", path: "/purchase/[id]/receive", group: "Stores", built: true, perm: "stock.receive", summary: "Receive delivered goods at store or site." },
  { id: "S26", title: "Stock", path: "/inventory", group: "Stores", nav: true, built: true, perm: "stock.view", summary: "Stock on hand by store and site." },
  { id: "S27", title: "Transfers", path: "/inventory/transfers", group: "Stores", nav: true, built: false, perm: "stock.view", summary: "Issue, transfer and return material." },
  { id: "S28", title: "Work orders", path: "/subcontract", group: "Subcontract", nav: true, built: false, perm: "project.view", summary: "Subcontractor work orders." },
  { id: "S29", title: "Subcontractor bills", path: "/subcontract/bills", group: "Subcontract", built: false, perm: "project.view", summary: "Measurement bills." },
  { id: "S30", title: "Client invoices", path: "/accounting/invoices", group: "Accounting", nav: true, built: true, perm: "invoice.view", summary: "Invoices and their payment status." },
  { id: "S31", title: "Invoice", path: "/accounting/invoices/[id]", group: "Accounting", built: true, perm: "invoice.view", summary: "Lines, VAT, post and send." },
  { id: "S32", title: "Vendor bills", path: "/accounting/bills", group: "Accounting", nav: true, built: false, perm: "invoice.view", summary: "Bills matched to purchase orders." },
  { id: "S33", title: "Payments", path: "/accounting/payments", group: "Accounting", nav: true, built: false, perm: "invoice.view", summary: "Receipts and payments." },
  { id: "S34", title: "Bank reconciliation", path: "/accounting/bank", group: "Accounting", built: false, perm: "invoice.post", summary: "Match bank lines to payments." },
  { id: "S35", title: "Journal entries", path: "/accounting/journal", group: "Accounting", nav: true, built: true, perm: "invoice.view", summary: "Every posted entry." },
  { id: "S36", title: "Financial reports", path: "/accounting/reports", group: "Accounting", nav: true, built: false, perm: "invoice.post", summary: "P&L, balance sheet, VAT return." },
  { id: "S37", title: "Expenses", path: "/expenses", group: "People", nav: true, built: false, perm: "dashboard.view", summary: "Expense claims." },
  { id: "S38", title: "Employees", path: "/hr/employees", group: "People", nav: true, built: false, perm: "dashboard.view", summary: "Employee directory and documents." },
  { id: "S39", title: "Attendance", path: "/hr/attendance", group: "People", built: false, perm: "dashboard.view", summary: "Check in and out, site muster roll." },
  { id: "S40", title: "Timesheets", path: "/timesheets", group: "People", built: false, perm: "dashboard.view", summary: "Hours by project and task." },
  { id: "S41", title: "Leave", path: "/hr/leave", group: "People", built: false, perm: "dashboard.view", summary: "Leave requests and balances." },
  { id: "S42", title: "Payroll", path: "/hr/payroll", group: "People", built: false, perm: "dashboard.view", summary: "Payslips, WPS file, gratuity." },
  { id: "S43", title: "Analytics", path: "/analytics", group: "Insights", nav: true, built: false, perm: "dashboard.view", summary: "Profitability and spend across projects." },
  { id: "S44", title: "Settings", path: "/settings", group: "Admin", nav: true, built: false, perm: "settings.manage", summary: "Company, taxes, users and approval rules." },
];

export const byId = (id: string) => SCREENS.find((s) => s.id === id)!;
