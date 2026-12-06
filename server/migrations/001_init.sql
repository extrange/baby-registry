-- Cherish Wish relational schema.
-- Money is stored as numeric; config stays JSONB to preserve the API shape.

create table registries (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  config jsonb not null default '{}'::jsonb,
  admin_password_hash text not null,
  access_password_hash text not null default '',
  guest_password text not null default '',
  reset_token_hash text,
  reset_expires_at timestamptz,
  reset_requested_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table items (
  registry_id uuid not null references registries(id) on delete cascade,
  id text not null,
  position integer not null,
  title text not null,
  category text not null default 'stocking-stuffers',
  image text,
  price_sgd numeric(10,2) not null default 0,
  needed integer not null default 1 check (needed between 1 and 999),
  note text not null default '',
  link text,
  wildcard boolean not null default false,
  permanent boolean not null default false,
  primary key (registry_id, id)
);

create table claims (
  registry_id uuid not null references registries(id) on delete cascade,
  id text not null,
  item_id text not null,
  item_title text not null default '',
  guest_name text,
  guest_email text,
  path char(1) not null check (path in ('A', 'B')),
  qty integer not null default 0,
  cash_amount numeric(10,2) not null default 0,
  buy_elsewhere boolean not null default false,
  status text not null default 'approved',
  wish text not null default '',
  gift_note text not null default '',
  team_vote text check (team_vote in ('boy', 'girl') or team_vote is null),
  created_at timestamptz not null default now(),
  primary key (registry_id, id)
);

create table wishes (
  registry_id uuid not null references registries(id) on delete cascade,
  id text not null,
  name text,
  email text,
  message text not null default '',
  vote text check (vote in ('boy', 'girl') or vote is null),
  predicted_birthday date,
  hidden boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (registry_id, id)
);

create table rsvps (
  registry_id uuid not null references registries(id) on delete cascade,
  id text not null,
  name text not null,
  email text,
  attending text not null check (attending in ('yes', 'no')),
  pax integer not null default 0,
  note text not null default '',
  created_at timestamptz not null default now(),
  primary key (registry_id, id)
);

create table events (
  registry_id uuid not null references registries(id) on delete cascade,
  id text not null,
  text text not null,
  created_at timestamptz not null default now(),
  primary key (registry_id, id)
);

create table suggested_lists (
  id text primary key,
  label text not null,
  position integer not null default 0,
  is_default boolean not null default false,
  seed_version integer not null default 2,
  created_at timestamptz not null default now()
);

create table suggested_list_items (
  list_id text not null references suggested_lists(id) on delete cascade,
  id text not null,
  position integer not null,
  title text not null,
  category text not null default 'stocking-stuffers',
  image text,
  price_sgd numeric(10,2) not null default 0,
  needed integer not null default 1 check (needed between 1 and 999),
  note text not null default '',
  link text,
  primary key (list_id, id)
);

create table app_settings (
  id boolean primary key default true check (id),
  developer_password_hash text not null,
  suggested_list_seed_version integer not null default 2,
  updated_at timestamptz not null default now()
);

create table sessions (
  token_hash text primary key,
  kind text not null check (kind in ('developer', 'admin', 'visitor')),
  registry_id uuid references registries(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index items_registry_position_idx on items (registry_id, position);
create index claims_registry_created_idx on claims (registry_id, created_at desc);
create index claims_item_status_idx on claims (registry_id, item_id, status);
create index wishes_registry_created_idx on wishes (registry_id, created_at desc);
create index rsvps_registry_created_idx on rsvps (registry_id, created_at desc);
create index events_registry_created_idx on events (registry_id, created_at desc);
create index suggested_lists_position_idx on suggested_lists (position);
create unique index suggested_lists_one_default_idx on suggested_lists (is_default) where is_default;
create index sessions_expires_idx on sessions (expires_at);
