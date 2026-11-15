-- Local email + password sign-in for development and the vertical slice.
-- Replaced by Supabase Auth (users.auth_user_id) before go-live; see erp/README.md.
create table local_credentials (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references users(id) on delete cascade,
  password_hash text not null,                    -- scrypt: salt:hash (hex)
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  token_hash text not null unique,                -- sha256 of the cookie value
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on sessions (user_id);
create index on sessions (expires_at);

create trigger local_credentials_updated_at before update on local_credentials for each row execute function set_updated_at();
create trigger sessions_updated_at before update on sessions for each row execute function set_updated_at();
