// The whole permission matrix lives here (architecture.md, "Who can see what").
// owner and admin can do everything; everyone else needs the action listed.

export type Role =
  | "admin" | "owner" | "project_manager" | "site_engineer"
  | "purchase" | "stores" | "accounts" | "hr" | "viewer";

export type Action =
  | "dashboard.view"
  | "lead.view" | "lead.edit"
  | "estimate.edit" | "estimate.approve"
  | "quote.edit" | "quote.sign" | "project.create"
  | "project.view_all" | "project.view" | "project.edit"
  | "mr.create" | "mr.approve"
  | "po.view" | "po.edit" | "po.confirm"
  | "stock.receive" | "stock.view"
  | "invoice.view" | "invoice.draft" | "invoice.post"
  | "settings.manage";

const MATRIX: Record<Exclude<Role, "owner" | "admin">, Action[]> = {
  project_manager: [
    "dashboard.view", "lead.view", "lead.edit", "estimate.edit", "estimate.approve",
    "quote.edit", "quote.sign", "project.create", "project.view", "project.edit",
    "mr.create", "mr.approve", "po.view", "stock.view", "invoice.view", "invoice.draft",
  ],
  site_engineer: ["dashboard.view", "project.view", "mr.create", "stock.receive", "stock.view", "po.view"],
  purchase: ["dashboard.view", "project.view_all", "project.view", "po.view", "po.edit", "po.confirm", "stock.view"],
  stores: ["dashboard.view", "project.view_all", "project.view", "po.view", "stock.receive", "stock.view"],
  accounts: [
    "dashboard.view", "project.view_all", "project.view", "po.view", "stock.view",
    "invoice.view", "invoice.draft", "invoice.post",
  ],
  hr: ["dashboard.view"],
  viewer: ["dashboard.view", "project.view_all", "project.view", "lead.view", "po.view", "invoice.view"],
};

export function can(role: Role, action: Action): boolean {
  if (role === "owner" || role === "admin") return true;
  return MATRIX[role]?.includes(action) ?? false;
}

/** Roles that only see projects they are a member of. */
export function isProjectScoped(role: Role): boolean {
  return !can(role, "project.view_all");
}

export const ROLE_LABEL: Record<Role, string> = {
  admin: "Administrator", owner: "Owner", project_manager: "Project manager",
  site_engineer: "Site engineer", purchase: "Purchase", stores: "Stores",
  accounts: "Accounts", hr: "HR", viewer: "Viewer",
};
