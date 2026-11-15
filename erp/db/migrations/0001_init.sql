-- Interiors project ERP: first migration (Postgres 15+)
-- Built from replica/recon.md. Every table has id, created_at, updated_at and an
-- owner column (company_id). Money is integer fils (1 AED = 100 fils) plus a
-- currency column. Times are timestamptz in UTC; business dates are `date`.
-- Access rules: data-layer checks in the app's server code (see
-- architecture.md). Browsers never get a direct database connection, so RLS is
-- not used.

create extension if not exists pgcrypto;
create extension if not exists btree_gist;

-- ---------------------------------------------------------------------------
-- Shared types
-- ---------------------------------------------------------------------------
create domain amount as bigint;                 -- fils, signed where noted
create domain qty    as numeric(14,3);          -- quantities: m2, rm, nos, kg
create domain rate   as numeric(14,4);          -- unit rates and fx rates
create domain pct    as numeric(7,4) check (value between -100 and 100);
create domain ccy    as char(3) check (value ~ '^[A-Z]{3}$');

create type cost_head as enum ('material','labour','subcontract','overhead','other');

create or replace function set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;

-- ---------------------------------------------------------------------------
-- Core: company, users, numbering, approvals, audit, files, comments
-- ---------------------------------------------------------------------------
create table companies (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  name_ar text,
  trn text,                                       -- UAE VAT tax registration number
  trade_licence_no text,
  trade_licence_expiry date,
  base_currency ccy not null default 'AED',
  fiscal_year_start_month smallint not null default 1 check (fiscal_year_start_month between 1 and 12),
  timezone text not null default 'Asia/Dubai',
  emirate text not null default 'Dubai',
  wps_employer_id text,
  address jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table users (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete restrict,
  auth_user_id uuid unique,                       -- id from the auth provider
  email text not null,
  full_name text not null,
  role text not null check (role in ('admin','owner','project_manager','site_engineer',
                                     'purchase','stores','accounts','hr','viewer')),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, email)
);
create index on users (company_id);

-- Gapless document numbers (FTA expects sequential tax invoice numbers).
-- next_doc_number() row-locks the counter inside the caller's transaction.
create table doc_sequences (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  doc_type text not null,                         -- 'INV','CRN','BILL','PO','RFQ','MR','VO','WO','QT','PAY','JV','EXP','GRN'
  year smallint not null,
  prefix text not null,
  next_number integer not null default 1 check (next_number > 0),
  padding smallint not null default 5,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, doc_type, year)
);

create or replace function next_doc_number(p_company uuid, p_type text, p_year smallint)
returns text language plpgsql as $$
declare r doc_sequences;
begin
  update doc_sequences set next_number = next_number + 1
   where company_id = p_company and doc_type = p_type and year = p_year
   returning * into r;
  if not found then
    raise exception 'no sequence for % % %', p_company, p_type, p_year;
  end if;
  return r.prefix || '/' || p_year || '/' || lpad((r.next_number - 1)::text, r.padding, '0');
end $$;

create table approval_rules (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  doc_type text not null check (doc_type in ('material_request','purchase_order','variation_order',
                                             'expense_report','leave_request','subcon_bill','vendor_bill','payment')),
  min_amount amount not null default 0,
  over_budget_only boolean not null default false,
  approver_role text,
  approver_user_id uuid references users(id) on delete set null,
  sequence smallint not null default 1,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (approver_role is not null or approver_user_id is not null)
);
create index on approval_rules (company_id, doc_type, active);

create table approvals (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  doc_type text not null,
  doc_id uuid not null,
  rule_id uuid references approval_rules(id) on delete set null,
  step smallint not null default 1,
  approver_role text,
  approver_user_id uuid references users(id) on delete set null,
  status text not null default 'pending' check (status in ('pending','approved','refused','cancelled')),
  decided_by uuid references users(id) on delete set null,
  decided_at timestamptz,
  comment text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (doc_type, doc_id, step)
);
create index on approvals (company_id, status, approver_role);
create index on approvals (approver_user_id, status);

create table audit_log (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  user_id uuid references users(id) on delete set null,
  table_name text not null,
  record_id uuid not null,
  action text not null check (action in ('insert','update','delete','state')),
  before jsonb,
  after jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on audit_log (table_name, record_id, created_at);
create index on audit_log (company_id, created_at);

create table files (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  owner_table text not null,                      -- e.g. 'daily_reports', 'expenses'
  owner_id uuid not null,
  storage_key text not null unique,               -- object storage path
  file_name text not null,
  mime_type text not null,
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 52428800),  -- 50 MB cap
  uploaded_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on files (owner_table, owner_id);

create table comments (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  owner_table text not null,
  owner_id uuid not null,
  author_id uuid references users(id) on delete set null,
  kind text not null default 'note' check (kind in ('note','message','activity')),
  body text not null,
  due_date date,                                  -- for activities
  done boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on comments (owner_table, owner_id, created_at);

-- ---------------------------------------------------------------------------
-- Partners (clients, vendors, subcontractors)
-- ---------------------------------------------------------------------------
create table partners (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  is_client boolean not null default false,
  is_vendor boolean not null default false,
  is_subcontractor boolean not null default false,
  name text not null,
  name_ar text,
  trn text,
  phone text,
  email text,
  address jsonb not null default '{}',
  country char(2) not null default 'AE',
  payment_terms_days smallint not null default 30 check (payment_terms_days >= 0),
  bank_iban text,
  trade_licence_expiry date,
  rating smallint check (rating between 1 and 5),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (is_client or is_vendor or is_subcontractor)
);
create index on partners (company_id, name);
create index on partners (company_id) where is_vendor or is_subcontractor;

-- ---------------------------------------------------------------------------
-- Accounting masters (needed by products, taxes and documents)
-- ---------------------------------------------------------------------------
create table accounts (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  code text not null,
  name text not null,
  type text not null check (type in ('asset','liability','equity','income','expense')),
  subtype text,                                   -- receivable, payable, bank, cash, vat, provision...
  reconcile boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, code)
);

create table journals (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  code text not null,
  name text not null,
  type text not null check (type in ('sale','purchase','bank','cash','general','payroll')),
  default_account_id uuid references accounts(id) on delete restrict,
  currency ccy,
  bank_iban text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, code)
);

create table taxes (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  name text not null,                             -- 'VAT 5%', 'Zero rated', 'Exempt', 'RCM 5%'
  scope text not null check (scope in ('sale','purchase')),
  rate pct not null,
  kind text not null default 'standard' check (kind in ('standard','zero','exempt','reverse_charge','out_of_scope')),
  account_id uuid references accounts(id) on delete restrict,
  vat_return_box text,                            -- FTA return box this tax reports to
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on taxes (company_id, scope);

create table fx_rates (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  currency ccy not null,
  rate_date date not null,
  rate_to_base rate not null check (rate_to_base > 0),   -- 1 unit of currency = x AED
  source text not null default 'CBUAE',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, currency, rate_date)
);

create table fiscal_locks (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade unique,
  lock_date date,                                 -- nothing on or before this date can be posted or changed
  tax_lock_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Products, rate library
-- ---------------------------------------------------------------------------
create table products (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  sku text,
  name text not null,
  type text not null check (type in ('stock','consumable','service')),
  uom text not null,                              -- 'nos','m2','rm','kg','ltr','sheet','set'
  category text,
  standard_cost amount not null default 0 check (standard_cost >= 0),
  purchase_tax_id uuid references taxes(id) on delete set null,
  expense_account_id uuid references accounts(id) on delete set null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, sku)
);
create index on products (company_id, name);

create table vendor_prices (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  product_id uuid not null references products(id) on delete cascade,
  vendor_id uuid not null references partners(id) on delete cascade,
  price amount not null check (price >= 0),
  currency ccy not null default 'AED',
  min_qty qty not null default 0,
  lead_time_days smallint,
  valid_from date,
  valid_to date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on vendor_prices (product_id);
create index on vendor_prices (vendor_id);

create table rate_items (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  code text not null,
  name text not null,
  uom text not null,
  category text,                                  -- joinery, gypsum, flooring, painting, MEP...
  material_rate amount not null default 0 check (material_rate >= 0),
  labour_rate amount not null default 0 check (labour_rate >= 0),
  subcontract_rate amount not null default 0 check (subcontract_rate >= 0),
  overhead_pct pct not null default 0,
  product_id uuid references products(id) on delete set null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, code)
);

-- ---------------------------------------------------------------------------
-- Pre-sales and estimating
-- ---------------------------------------------------------------------------
create table leads (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  client_id uuid references partners(id) on delete set null,
  title text not null,
  contact_name text,
  contact_phone text,
  contact_email text,
  site_address text,
  scope text,
  est_budget amount check (est_budget >= 0),
  source text,
  stage text not null default 'new' check (stage in ('new','site_visit','estimating','quoted','won','lost')),
  lost_reason text,
  owner_id uuid references users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (stage <> 'lost' or lost_reason is not null)
);
create index on leads (company_id, stage);
create index on leads (owner_id);
create index on leads (client_id);

create table measurements (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  lead_id uuid references leads(id) on delete cascade,
  project_id uuid,                                -- fk added after projects
  area text not null,
  length_m numeric(10,3),
  width_m numeric(10,3),
  height_m numeric(10,3),
  notes text,
  taken_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (lead_id is not null or project_id is not null)
);
create index on measurements (lead_id);
create index on measurements (project_id);

create table estimates (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  lead_id uuid not null references leads(id) on delete cascade,
  version smallint not null default 1 check (version > 0),
  status text not null default 'draft' check (status in ('draft','approved','superseded')),
  margin_pct pct not null default 0,
  total_cost amount not null default 0,
  total_sell amount not null default 0,
  notes text,
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (lead_id, version)
);
create index on estimates (company_id, status);

create table boq_lines (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  estimate_id uuid not null references estimates(id) on delete cascade,
  section text not null,                          -- 'Living room', 'Joinery', ...
  sort_order integer not null default 0,
  rate_item_id uuid references rate_items(id) on delete set null,
  description text not null,
  uom text not null,
  quantity qty not null check (quantity >= 0),
  material_cost amount not null default 0,        -- per unit
  labour_cost amount not null default 0,
  subcontract_cost amount not null default 0,
  overhead_pct pct not null default 0,
  sell_rate amount not null default 0,            -- per unit, after margin
  is_optional boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on boq_lines (estimate_id, sort_order);

create table quotations (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  number text not null,
  estimate_id uuid not null references estimates(id) on delete restrict,
  client_id uuid not null references partners(id) on delete restrict,
  version smallint not null default 1,
  status text not null default 'draft' check (status in ('draft','sent','signed','expired','cancelled')),
  currency ccy not null default 'AED',
  subtotal amount not null default 0,
  vat_amount amount not null default 0,
  total amount not null default 0,
  valid_until date,
  terms text,
  sent_at timestamptz,
  signed_at timestamptz,
  signed_by_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, number),
  check (status <> 'signed' or signed_at is not null)
);
create index on quotations (company_id, status);
create index on quotations (client_id);
create index on quotations (estimate_id);

create table payment_schedule_lines (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  quotation_id uuid not null references quotations(id) on delete cascade,
  sort_order integer not null default 0,
  name text not null,                             -- 'Advance', 'On joinery delivery', 'On handover'
  trigger text not null check (trigger in ('advance','milestone','progress','handover','retention_release')),
  pct_of_contract pct,
  fixed_amount amount,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((pct_of_contract is null) <> (fixed_amount is null))
);
create index on payment_schedule_lines (quotation_id);

-- ---------------------------------------------------------------------------
-- Projects
-- ---------------------------------------------------------------------------
create table projects (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  code text not null,
  name text not null,
  client_id uuid not null references partners(id) on delete restrict,
  quotation_id uuid unique references quotations(id) on delete restrict,
  pm_id uuid references users(id) on delete set null,
  site_address text,
  start_date date,
  end_date date,
  currency ccy not null default 'AED',
  contract_value amount not null default 0 check (contract_value >= 0),  -- excl. VAT, plus approved VOs
  retention_pct pct not null default 0,
  phase text not null default 'mobilising' check (phase in ('mobilising','permits','on_site','handover','defects_liability','closed')),
  health text not null default 'on_track' check (health in ('on_track','at_risk','off_track','on_hold','done')),
  progress_pct pct not null default 0 check (progress_pct >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, code),
  check (end_date is null or start_date is null or end_date >= start_date)
);
create index on projects (company_id, phase);
create index on projects (client_id);
create index on projects (pm_id);

alter table measurements add constraint measurements_project_fk
  foreign key (project_id) references projects(id) on delete cascade;

create table project_members (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  project_id uuid not null references projects(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (project_id, user_id)
);
create index on project_members (user_id);

create table budget_lines (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  project_id uuid not null references projects(id) on delete cascade,
  cost_head cost_head not null,
  planned amount not null default 0 check (planned >= 0),
  source text not null default 'boq' check (source in ('boq','variation','manual')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (project_id, cost_head, source)
);

create table milestones (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  project_id uuid not null references projects(id) on delete cascade,
  schedule_line_id uuid references payment_schedule_lines(id) on delete set null,
  name text not null,
  deadline date,
  amount amount not null default 0 check (amount >= 0),
  reached_at timestamptz,
  invoiced boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on milestones (project_id);

create table task_stages (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  project_id uuid references projects(id) on delete cascade,   -- null = shared stage
  name text not null,
  sort_order integer not null default 0,
  folded boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on task_stages (project_id, sort_order);

create table tasks (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  project_id uuid not null references projects(id) on delete cascade,
  parent_id uuid references tasks(id) on delete cascade,
  stage_id uuid references task_stages(id) on delete set null,
  milestone_id uuid references milestones(id) on delete set null,
  boq_section text,
  name text not null,
  description text,
  status text not null default 'in_progress'
    check (status in ('in_progress','changes_requested','approved','done','cancelled')),
  start_date date,
  deadline date,
  planned_hours numeric(8,2) check (planned_hours >= 0),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (parent_id is null or parent_id <> id)
);
create index on tasks (project_id, stage_id, sort_order);
create index on tasks (parent_id);
create index on tasks (milestone_id);
create index on tasks (company_id, deadline) where status not in ('done','cancelled');

create table task_assignees (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  task_id uuid not null references tasks(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (task_id, user_id)
);
create index on task_assignees (user_id);

create table task_dependencies (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  task_id uuid not null references tasks(id) on delete cascade,
  depends_on_id uuid not null references tasks(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (task_id, depends_on_id),
  check (task_id <> depends_on_id)
);
create index on task_dependencies (depends_on_id);

create table project_updates (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  project_id uuid not null references projects(id) on delete cascade,
  health text not null check (health in ('on_track','at_risk','off_track','on_hold','done')),
  progress_pct pct not null check (progress_pct >= 0),
  notes text,
  author_id uuid references users(id) on delete set null,
  update_date date not null default current_date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on project_updates (project_id, update_date desc);

create table daily_reports (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  project_id uuid not null references projects(id) on delete cascade,
  report_date date not null,
  work_done text not null,
  issues text,
  weather text,
  status text not null default 'draft' check (status in ('draft','submitted','approved')),
  submitted_by uuid references users(id) on delete set null,
  approved_by uuid references users(id) on delete set null,
  client_uuid uuid unique,                        -- idempotency key from the offline PWA queue
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (project_id, report_date)
);
create index on daily_reports (company_id, report_date);

create table daily_report_manpower (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  daily_report_id uuid not null references daily_reports(id) on delete cascade,
  trade text not null,                            -- carpenter, painter, electrician, helper
  headcount smallint not null check (headcount >= 0),
  subcontractor_id uuid references partners(id) on delete set null,
  hours numeric(6,2) check (hours >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on daily_report_manpower (daily_report_id);

create table variation_orders (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  project_id uuid not null references projects(id) on delete cascade,
  number text not null,
  title text not null,
  description text,
  status text not null default 'draft' check (status in ('draft','sent','approved','rejected')),
  cost_total amount not null default 0,           -- signed: negative = scope reduction
  sell_total amount not null default 0,
  signed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, number)
);
create index on variation_orders (project_id, status);

create table variation_lines (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  variation_order_id uuid not null references variation_orders(id) on delete cascade,
  rate_item_id uuid references rate_items(id) on delete set null,
  description text not null,
  cost_head cost_head not null,
  uom text not null,
  quantity qty not null,                          -- may be negative (omission)
  cost_rate amount not null default 0,
  sell_rate amount not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on variation_lines (variation_order_id);

create table snags (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  project_id uuid not null references projects(id) on delete cascade,
  area text not null,
  description text not null,
  owner_id uuid references users(id) on delete set null,
  subcontractor_id uuid references partners(id) on delete set null,
  status text not null default 'open' check (status in ('open','fixed','verified')),
  due_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on snags (project_id, status);

create table permits (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  project_id uuid not null references projects(id) on delete cascade,
  authority text not null check (authority in ('landlord_developer','dubai_municipality','civil_defence',
                                               'dewa','free_zone','other')),
  name text not null,
  reference text,
  status text not null default 'to_apply' check (status in ('to_apply','applied','approved','rejected','expired')),
  fee amount check (fee >= 0),
  applied_on date,
  approved_on date,
  expiry_date date,
  required_for_site boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on permits (project_id, status);
create index on permits (company_id, expiry_date) where status = 'approved';

create table document_folders (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  project_id uuid references projects(id) on delete cascade,
  parent_id uuid references document_folders(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on document_folders (project_id);
create index on document_folders (parent_id);

create table documents (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  folder_id uuid not null references document_folders(id) on delete cascade,
  name text not null,
  version smallint not null default 1,
  file_id uuid not null references files(id) on delete restrict,
  tags text[] not null default '{}',
  share_token text unique,
  share_expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on documents (folder_id);
create index on documents using gin (tags);

-- ---------------------------------------------------------------------------
-- Procurement and inventory
-- ---------------------------------------------------------------------------
create table locations (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  name text not null,
  type text not null check (type in ('warehouse','site','vendor','customer','scrap','adjustment')),
  project_id uuid references projects(id) on delete restrict,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (type <> 'site' or project_id is not null)
);
create index on locations (company_id, type);
create unique index on locations (project_id) where type = 'site';

create table material_requests (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  number text not null,
  project_id uuid not null references projects(id) on delete restrict,
  requested_by uuid references users(id) on delete set null,
  needed_by date,
  status text not null default 'draft'
    check (status in ('draft','submitted','approved','partly_ordered','ordered','rejected','cancelled')),
  over_boq boolean not null default false,        -- set by the app; forces extra approval
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, number)
);
create index on material_requests (project_id, status);
create index on material_requests (company_id, status);

create table material_request_lines (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  material_request_id uuid not null references material_requests(id) on delete cascade,
  product_id uuid not null references products(id) on delete restrict,
  boq_line_id uuid references boq_lines(id) on delete set null,
  quantity qty not null check (quantity > 0),
  qty_ordered qty not null default 0 check (qty_ordered >= 0),
  qty_issued_from_stock qty not null default 0 check (qty_issued_from_stock >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on material_request_lines (material_request_id);
create index on material_request_lines (product_id);
create index on material_request_lines (boq_line_id);

create table purchase_agreements (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  number text not null,
  vendor_id uuid not null references partners(id) on delete restrict,
  start_date date not null,
  end_date date not null,
  status text not null default 'draft' check (status in ('draft','confirmed','done','cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, number),
  check (end_date >= start_date)
);
create index on purchase_agreements (vendor_id);

create table purchase_agreement_lines (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  agreement_id uuid not null references purchase_agreements(id) on delete cascade,
  product_id uuid not null references products(id) on delete restrict,
  price amount not null check (price >= 0),
  max_qty qty,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on purchase_agreement_lines (agreement_id);

create table purchase_orders (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  number text not null,
  vendor_id uuid not null references partners(id) on delete restrict,
  project_id uuid references projects(id) on delete restrict,     -- null = stock for warehouse
  material_request_id uuid references material_requests(id) on delete set null,
  agreement_id uuid references purchase_agreements(id) on delete set null,
  tender_group_id uuid,                           -- alternatives compared together (S22)
  state text not null default 'draft'
    check (state in ('draft','sent','to_approve','purchase','locked','cancelled')),
  bill_control text not null default 'received' check (bill_control in ('ordered','received')),
  currency ccy not null default 'AED',
  fx_rate rate not null default 1 check (fx_rate > 0),
  deliver_to_location_id uuid references locations(id) on delete restrict,
  order_deadline date,
  expected_date date,
  vendor_reference text,
  subtotal amount not null default 0,
  vat_amount amount not null default 0,
  total amount not null default 0,
  confirmed_at timestamptz,
  buyer_id uuid references users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, number)
);
create index on purchase_orders (company_id, state);
create index on purchase_orders (vendor_id);
create index on purchase_orders (project_id);
create index on purchase_orders (material_request_id);
create index on purchase_orders (tender_group_id) where tender_group_id is not null;

create table purchase_order_lines (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  purchase_order_id uuid not null references purchase_orders(id) on delete cascade,
  product_id uuid not null references products(id) on delete restrict,
  mr_line_id uuid references material_request_lines(id) on delete set null,
  description text,
  quantity qty not null check (quantity > 0),
  unit_price amount not null check (unit_price >= 0),   -- in PO currency
  tax_id uuid references taxes(id) on delete restrict,
  qty_received qty not null default 0 check (qty_received >= 0),
  qty_billed qty not null default 0 check (qty_billed >= 0),
  cost_head cost_head not null default 'material',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on purchase_order_lines (purchase_order_id);
create index on purchase_order_lines (product_id);
create index on purchase_order_lines (mr_line_id);

-- A picking groups stock moves: a goods receipt (GRN), an issue to site, a return.
create table pickings (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  number text not null,
  kind text not null check (kind in ('receipt','issue','transfer','return','scrap','adjustment')),
  purchase_order_id uuid references purchase_orders(id) on delete restrict,
  project_id uuid references projects(id) on delete restrict,
  from_location_id uuid not null references locations(id) on delete restrict,
  to_location_id uuid not null references locations(id) on delete restrict,
  state text not null default 'draft' check (state in ('draft','ready','done','cancelled')),
  backorder_of_id uuid references pickings(id) on delete set null,
  done_at timestamptz,
  done_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, number),
  check (from_location_id <> to_location_id)
);
create index on pickings (company_id, state);
create index on pickings (purchase_order_id);
create index on pickings (project_id);

create table stock_moves (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  picking_id uuid not null references pickings(id) on delete cascade,
  product_id uuid not null references products(id) on delete restrict,
  po_line_id uuid references purchase_order_lines(id) on delete set null,
  quantity qty not null check (quantity > 0),
  rejected_qty qty not null default 0 check (rejected_qty >= 0),
  unit_cost amount not null default 0 check (unit_cost >= 0),   -- AED, for valuation and project cost
  from_location_id uuid not null references locations(id) on delete restrict,
  to_location_id uuid not null references locations(id) on delete restrict,
  project_id uuid references projects(id) on delete restrict,
  state text not null default 'draft' check (state in ('draft','ready','done','cancelled')),
  done_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (from_location_id <> to_location_id),
  check (state <> 'done' or done_at is not null)
);
create index on stock_moves (picking_id);
create index on stock_moves (product_id, state);
create index on stock_moves (from_location_id) where state = 'done';
create index on stock_moves (to_location_id) where state = 'done';
create index on stock_moves (project_id);
create index on stock_moves (po_line_id);

-- On-hand = sum(in) - sum(out) of done moves per product and location.
create view stock_on_hand as
select company_id, product_id, location_id, sum(q) as quantity, sum(v) as value
from (
  select company_id, product_id, to_location_id as location_id, quantity as q, quantity * unit_cost as v
    from stock_moves where state = 'done'
  union all
  select company_id, product_id, from_location_id, -quantity, -(quantity * unit_cost)
    from stock_moves where state = 'done'
) m group by company_id, product_id, location_id;

-- ---------------------------------------------------------------------------
-- Subcontractors
-- ---------------------------------------------------------------------------
create table work_orders (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  number text not null,
  project_id uuid not null references projects(id) on delete restrict,
  subcontractor_id uuid not null references partners(id) on delete restrict,
  scope text not null,
  retention_pct pct not null default 0,
  advance_amount amount not null default 0 check (advance_amount >= 0),
  status text not null default 'draft' check (status in ('draft','issued','in_progress','closed','cancelled')),
  start_date date,
  end_date date,
  total amount not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, number)
);
create index on work_orders (project_id);
create index on work_orders (subcontractor_id);

create table work_order_lines (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  work_order_id uuid not null references work_orders(id) on delete cascade,
  boq_line_id uuid references boq_lines(id) on delete set null,
  description text not null,
  uom text not null,
  quantity qty not null check (quantity > 0),
  rate amount not null check (rate >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on work_order_lines (work_order_id);

create table subcon_bills (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  number text not null,
  work_order_id uuid not null references work_orders(id) on delete restrict,
  period_from date not null,
  period_to date not null,
  gross amount not null default 0,
  advance_recovery amount not null default 0 check (advance_recovery >= 0),
  retention amount not null default 0 check (retention >= 0),
  other_deductions amount not null default 0 check (other_deductions >= 0),
  net amount not null default 0,
  status text not null default 'draft' check (status in ('draft','verified','approved','posted','paid','cancelled')),
  move_id uuid,                                   -- fk added after moves
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, number),
  check (period_to >= period_from)
);
create index on subcon_bills (work_order_id);

create table subcon_bill_lines (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  subcon_bill_id uuid not null references subcon_bills(id) on delete cascade,
  work_order_line_id uuid not null references work_order_lines(id) on delete restrict,
  qty_this_period qty not null check (qty_this_period >= 0),
  qty_to_date qty not null check (qty_to_date >= qty_this_period),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (subcon_bill_id, work_order_line_id)
);
create index on subcon_bill_lines (work_order_line_id);

-- ---------------------------------------------------------------------------
-- Accounting documents: one `moves` table for invoices, credit notes, bills,
-- subcontractor bills and journal entries (double entry in move_lines).
-- ---------------------------------------------------------------------------
create table moves (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  number text,                                    -- assigned on post, gapless
  type text not null check (type in ('out_invoice','out_refund','in_invoice','in_refund','entry')),
  journal_id uuid not null references journals(id) on delete restrict,
  partner_id uuid references partners(id) on delete restrict,
  project_id uuid references projects(id) on delete restrict,
  purchase_order_id uuid references purchase_orders(id) on delete set null,
  reversed_move_id uuid references moves(id) on delete restrict,   -- credit note / reversal of
  invoice_kind text check (invoice_kind in ('advance','milestone','progress','variation','retention_release','final','regular')),
  move_date date not null,
  due_date date,
  currency ccy not null default 'AED',
  fx_rate rate not null default 1 check (fx_rate > 0),
  state text not null default 'draft' check (state in ('draft','posted','cancelled')),
  payment_state text not null default 'not_paid'
    check (payment_state in ('not_paid','in_payment','partial','paid','reversed')),
  should_be_paid text check (should_be_paid in ('yes','no','exception')),   -- 3-way match on bills
  vendor_reference text,
  amount_untaxed amount not null default 0,
  amount_tax amount not null default 0,
  amount_total amount not null default 0,
  amount_residual amount not null default 0,
  posted_at timestamptz,
  posted_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, number),
  check (state <> 'posted' or number is not null)
);
create index on moves (company_id, type, state, move_date);
create index on moves (partner_id);
create index on moves (project_id);
create index on moves (purchase_order_id);
create index on moves (company_id, due_date) where state = 'posted' and payment_state in ('not_paid','partial');

alter table subcon_bills add constraint subcon_bills_move_fk
  foreign key (move_id) references moves(id) on delete restrict;

create table move_lines (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  move_id uuid not null references moves(id) on delete cascade,
  account_id uuid not null references accounts(id) on delete restrict,
  partner_id uuid references partners(id) on delete restrict,
  project_id uuid references projects(id) on delete restrict,
  cost_head cost_head,
  label text,
  product_id uuid references products(id) on delete restrict,
  quantity qty,
  unit_price amount,
  tax_id uuid references taxes(id) on delete restrict,
  tax_base_amount amount,                         -- set on tax lines, for the VAT return
  debit amount not null default 0 check (debit >= 0),     -- AED
  credit amount not null default 0 check (credit >= 0),   -- AED
  amount_currency amount,                         -- signed, in move currency
  milestone_id uuid references milestones(id) on delete set null,
  variation_order_id uuid references variation_orders(id) on delete set null,
  reconciled boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (not (debit > 0 and credit > 0))
);
create index on move_lines (move_id);
create index on move_lines (account_id);
create index on move_lines (partner_id);
create index on move_lines (project_id, cost_head);
create index on move_lines (tax_id);

-- A move can only be posted if it balances and its date is after the lock date.
create or replace function check_move_post() returns trigger language plpgsql as $$
declare d bigint; c bigint; lock_d date;
begin
  if new.state = 'posted' and (tg_op = 'INSERT' or old.state <> 'posted') then
    select coalesce(sum(debit),0), coalesce(sum(credit),0) into d, c from move_lines where move_id = new.id;
    if d <> c then raise exception 'move % is not balanced (debit %, credit %)', new.id, d, c; end if;
    if d = 0 then raise exception 'move % has no amounts', new.id; end if;
    select lock_date into lock_d from fiscal_locks where company_id = new.company_id;
    if lock_d is not null and new.move_date <= lock_d then
      raise exception 'period is locked up to %', lock_d;
    end if;
    new.posted_at := coalesce(new.posted_at, now());
  end if;
  if tg_op = 'UPDATE' and old.state = 'posted' and new.state = 'posted' and
     (new.move_date, new.amount_total, new.partner_id, new.journal_id) is distinct from
     (old.move_date, old.amount_total, old.partner_id, old.journal_id) then
    raise exception 'posted move % cannot be edited; reverse it instead', old.id;
  end if;
  return new;
end $$;
create trigger moves_check_post before insert or update on moves
  for each row execute function check_move_post();

create or replace function protect_posted_lines() returns trigger language plpgsql as $$
declare s text;
begin
  select state into s from moves where id = coalesce(new.move_id, old.move_id);
  if s = 'posted' and not (tg_op = 'UPDATE' and
      (new.debit, new.credit, new.account_id, new.move_id) is not distinct from
      (old.debit, old.credit, old.account_id, old.move_id)) then
    raise exception 'lines of a posted move cannot be changed';
  end if;
  return coalesce(new, old);
end $$;
create trigger move_lines_protect before insert or update or delete on move_lines
  for each row execute function protect_posted_lines();

create table payments (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  number text,
  direction text not null check (direction in ('inbound','outbound')),
  partner_id uuid references partners(id) on delete restrict,
  journal_id uuid not null references journals(id) on delete restrict,
  payment_date date not null,
  amount amount not null check (amount > 0),
  currency ccy not null default 'AED',
  method text not null default 'bank_transfer' check (method in ('bank_transfer','cheque','cash','card','pdc')),
  cheque_no text,
  cheque_date date,                               -- post-dated cheques are common in the UAE
  state text not null default 'draft' check (state in ('draft','posted','cancelled')),
  move_id uuid references moves(id) on delete restrict,
  memo text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, number)
);
create index on payments (partner_id);
create index on payments (company_id, payment_date);

create table payment_allocations (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  payment_id uuid not null references payments(id) on delete cascade,
  move_id uuid not null references moves(id) on delete restrict,   -- the invoice or bill paid
  amount amount not null check (amount > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (payment_id, move_id)
);
create index on payment_allocations (move_id);

create table bank_statement_lines (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  journal_id uuid not null references journals(id) on delete restrict,
  line_date date not null,
  amount amount not null,                         -- signed
  label text not null,
  reference text,
  import_hash text not null,                      -- same file imported twice = no duplicates
  matched_payment_id uuid references payments(id) on delete set null,
  matched_move_id uuid references moves(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (journal_id, import_hash)
);
create index on bank_statement_lines (journal_id, line_date);
create index on bank_statement_lines (journal_id) where matched_payment_id is null and matched_move_id is null;

-- Every cost or revenue that belongs to a project lands here once.
-- Profitability, budget vs actual and analytics all read this table.
create table analytic_lines (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  project_id uuid not null references projects(id) on delete restrict,
  cost_head cost_head,                            -- null for revenue
  kind text not null check (kind in ('revenue','cost')),
  source_table text not null check (source_table in ('move_lines','stock_moves','timesheets','expenses','payslip_lines','manual')),
  source_id uuid not null,
  line_date date not null,
  amount amount not null,                         -- AED, signed: revenue +, cost +
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (source_table, source_id),               -- idempotent: re-running a posting never double counts
  check (kind = 'revenue' or cost_head is not null)
);
create index on analytic_lines (project_id, kind, cost_head);
create index on analytic_lines (company_id, line_date);

-- Committed = ordered but not yet received or billed, whichever came first.
-- Goods become actual project cost when received (stock move), services when
-- billed, so subtracting the larger of the two never counts a cost twice.
-- A vendor bill for goods already received posts to a goods-received clearing
-- account, not to project cost again.
create view project_committed as
select po.company_id, po.project_id, pol.cost_head,
       sum(round((pol.quantity - greatest(pol.qty_received, pol.qty_billed)) * pol.unit_price * po.fx_rate))::bigint as committed
  from purchase_orders po join purchase_order_lines pol on pol.purchase_order_id = po.id
 where po.state in ('purchase','locked') and po.project_id is not null
   and pol.quantity > greatest(pol.qty_received, pol.qty_billed)
 group by po.company_id, po.project_id, pol.cost_head
union all
select wo.company_id, wo.project_id, 'subcontract'::cost_head,
       greatest(wo.total - coalesce((select sum(sb.gross) from subcon_bills sb
                                      where sb.work_order_id = wo.id and sb.status in ('approved','posted','paid')),0),0)
  from work_orders wo where wo.status in ('issued','in_progress');

create table einvoices (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  move_id uuid not null unique references moves(id) on delete restrict,
  provider text not null,                         -- the Accredited Service Provider
  idempotency_key uuid not null default gen_random_uuid() unique,
  status text not null default 'pending' check (status in ('pending','submitted','cleared','rejected','error')),
  provider_reference text,
  payload jsonb,
  response jsonb,
  attempts smallint not null default 0,
  last_attempt_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on einvoices (status) where status in ('pending','submitted','error');

-- ---------------------------------------------------------------------------
-- Expenses
-- ---------------------------------------------------------------------------
create table departments (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  name text not null,
  manager_employee_id uuid,                       -- fk added after employees
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, name)
);

create table employees (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  user_id uuid unique references users(id) on delete set null,
  employee_no text not null,
  full_name text not null,
  department_id uuid references departments(id) on delete set null,
  manager_id uuid references employees(id) on delete set null,
  job_title text,
  category text not null default 'staff' check (category in ('staff','site_labour')),
  nationality char(2) not null,                   -- drives UAE/GCC social insurance
  date_of_birth date,
  join_date date not null,
  leave_date date,
  departure_reason text check (departure_reason in ('resigned','terminated','end_of_contract','retired','deceased')),
  personal_id_no text,                            -- labour card / MOHRE person code, used in the WPS file
  bank_iban text,
  bank_routing_code text,
  cost_per_hour amount check (cost_per_hour >= 0),   -- for timesheet costing
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, employee_no),
  check (leave_date is null or leave_date >= join_date)
);
create index on employees (department_id);
create index on employees (manager_id);
create index on employees (company_id, active);

alter table departments add constraint departments_manager_fk
  foreign key (manager_employee_id) references employees(id) on delete set null;

create table expense_categories (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  name text not null,
  account_id uuid not null references accounts(id) on delete restrict,
  tax_id uuid references taxes(id) on delete set null,
  cost_head cost_head not null default 'other',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, name)
);

create table expense_reports (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  number text not null,
  employee_id uuid not null references employees(id) on delete restrict,
  status text not null default 'to_submit'
    check (status in ('to_submit','submitted','approved','posted','done','refused')),
  reimburse_via text not null default 'payment' check (reimburse_via in ('payment','payslip','company_card')),
  total amount not null default 0,
  move_id uuid references moves(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, number)
);
create index on expense_reports (employee_id, status);
create index on expense_reports (company_id, status);

create table expenses (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  employee_id uuid not null references employees(id) on delete restrict,
  report_id uuid references expense_reports(id) on delete set null,
  category_id uuid not null references expense_categories(id) on delete restrict,
  project_id uuid references projects(id) on delete restrict,
  expense_date date not null,
  description text not null,
  amount amount not null check (amount > 0),      -- incl. VAT, AED
  vat_amount amount not null default 0 check (vat_amount >= 0),
  vendor_trn text,                                -- needed to claim input VAT
  rebill_to_client boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (vat_amount <= amount)
);
create index on expenses (report_id);
create index on expenses (employee_id, expense_date);
create index on expenses (project_id);

-- ---------------------------------------------------------------------------
-- HR and payroll (UAE)
-- ---------------------------------------------------------------------------
create table employee_documents (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  employee_id uuid not null references employees(id) on delete cascade,
  type text not null check (type in ('passport','residence_visa','emirates_id','labour_card',
                                     'medical_insurance','driving_licence','other')),
  number text,
  issue_date date,
  expiry_date date,
  file_id uuid references files(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (expiry_date is null or issue_date is null or expiry_date >= issue_date)
);
create index on employee_documents (employee_id);
create index on employee_documents (company_id, expiry_date);

create table contracts (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  employee_id uuid not null references employees(id) on delete cascade,
  start_date date not null,
  end_date date,
  wage_type text not null default 'monthly' check (wage_type in ('monthly','hourly')),
  basic amount not null check (basic >= 0),
  housing_allowance amount not null default 0 check (housing_allowance >= 0),
  transport_allowance amount not null default 0 check (transport_allowance >= 0),
  other_allowance amount not null default 0 check (other_allowance >= 0),
  annual_leave_days smallint not null default 30 check (annual_leave_days >= 0),
  gratuity_daily_rate amount,                     -- override; default = basic / 30
  social_insurance boolean not null default false,   -- UAE/GCC nationals only
  dews boolean not null default false,            -- DIFC companies only
  state text not null default 'draft' check (state in ('draft','running','expired','cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date is null or end_date >= start_date),
  -- one running contract per employee at a time
  exclude using gist (employee_id with =, daterange(start_date, coalesce(end_date, 'infinity'::date), '[]') with &&)
    where (state = 'running')
);
create index on contracts (employee_id);

create table attendances (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  employee_id uuid not null references employees(id) on delete cascade,
  project_id uuid references projects(id) on delete set null,   -- site muster roll
  check_in timestamptz not null,
  check_out timestamptz,
  source text not null default 'web' check (source in ('web','mobile','kiosk','manual','import')),
  overtime_hours numeric(5,2) not null default 0 check (overtime_hours >= 0),
  overtime_status text check (overtime_status in ('to_approve','approved','refused')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (check_out is null or check_out > check_in)
);
create unique index attendances_one_open on attendances (employee_id) where check_out is null;
create index on attendances (employee_id, check_in);
create index on attendances (project_id, check_in);

create table timesheets (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  employee_id uuid not null references employees(id) on delete restrict,
  project_id uuid not null references projects(id) on delete restrict,
  task_id uuid references tasks(id) on delete set null,
  work_date date not null,
  hours numeric(5,2) not null check (hours > 0 and hours <= 24),
  cost amount not null default 0,                 -- hours x employee cost_per_hour at entry time
  description text,
  validated boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on timesheets (employee_id, work_date);
create index on timesheets (project_id, work_date);
create index on timesheets (task_id);

create table public_holidays (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  name text not null,
  date_from date not null,
  date_to date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (date_to >= date_from)
);
create index on public_holidays (company_id, date_from);

create table leave_types (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  name text not null,
  code text not null check (code in ('annual','sick_full','sick_half','sick_unpaid','unpaid',
                                     'maternity','parental','bereavement','hajj','study','other')),
  requires_allocation boolean not null default true,
  pay_pct pct not null default 100 check (pay_pct between 0 and 100),
  max_days_per_year smallint,                     -- e.g. sick: 15 / 30 / 45
  requires_certificate boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, code)
);

create table leave_allocations (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  employee_id uuid not null references employees(id) on delete cascade,
  leave_type_id uuid not null references leave_types(id) on delete restrict,
  year smallint not null,
  days numeric(6,2) not null check (days >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (employee_id, leave_type_id, year)
);

create table leave_requests (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  employee_id uuid not null references employees(id) on delete cascade,
  leave_type_id uuid not null references leave_types(id) on delete restrict,
  date_from date not null,
  date_to date not null,
  days numeric(6,2) not null check (days > 0),    -- working days, computed by the app
  reason text,
  state text not null default 'to_approve' check (state in ('to_approve','approved','refused','cancelled')),
  approved_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (date_to >= date_from),
  -- no overlapping open or approved leave for the same employee
  exclude using gist (employee_id with =, daterange(date_from, date_to, '[]') with &&)
    where (state in ('to_approve','approved'))
);
create index on leave_requests (company_id, state);
create index on leave_requests (employee_id, date_from);

create table payslip_batches (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  name text not null,                             -- 'Salary November 2026'
  period_from date not null,
  period_to date not null,
  state text not null default 'draft' check (state in ('draft','verify','done','paid','cancelled')),
  move_id uuid references moves(id) on delete restrict,
  wps_file_id uuid references files(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (period_to >= period_from)
);
create index on payslip_batches (company_id, period_from);

create table payslips (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  batch_id uuid references payslip_batches(id) on delete set null,
  employee_id uuid not null references employees(id) on delete restrict,
  contract_id uuid not null references contracts(id) on delete restrict,
  kind text not null default 'monthly' check (kind in ('monthly','end_of_service')),
  period_from date not null,
  period_to date not null,
  worked_days numeric(5,2) not null default 0,
  unpaid_days numeric(5,2) not null default 0,
  gross amount not null default 0,
  deductions amount not null default 0,
  net amount not null default 0,
  state text not null default 'draft' check (state in ('draft','verify','done','paid','cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (period_to >= period_from)
);
create unique index payslips_one_per_period on payslips (employee_id, period_from, kind) where state <> 'cancelled';
create index on payslips (batch_id);

create table payslip_lines (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  payslip_id uuid not null references payslips(id) on delete cascade,
  code text not null,                             -- BASIC, HRA, TRA, OT, UNPAID, SICK50, ADV, SI_EE, SI_ER, EOS, EOS_PROV, AL_PROV, NET
  name text not null,
  category text not null check (category in ('basic','allowance','overtime','deduction','company_contribution','provision','gratuity','net')),
  amount amount not null,
  on_payslip boolean not null default true,       -- provisions are hidden from the employee
  in_wps_variable boolean not null default false, -- shown as variable pay in the WPS file
  project_id uuid references projects(id) on delete set null,   -- labour cost split by timesheets
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on payslip_lines (payslip_id);
create index on payslip_lines (project_id);

-- ---------------------------------------------------------------------------
-- updated_at triggers on every table that has the column
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  for t in select table_name from information_schema.columns
            where table_schema = 'public' and column_name = 'updated_at'
              and table_name in (select table_name from information_schema.tables
                                  where table_schema = 'public' and table_type = 'BASE TABLE')
  loop
    execute format('create trigger %I before update on %I for each row execute function set_updated_at()',
                   t || '_updated_at', t);
  end loop;
end $$;
