-- ============================================================
-- TradeLogger — Supabase PostgreSQL schema
-- Multi-user MT5 trade journal
--
-- Run this in Supabase → SQL Editor (or `supabase db push`).
-- Requires the Supabase Auth (GoTrue) extension for auth.users.
-- ============================================================

-- Optional extension for security functions
create extension if not exists pgcrypto;

-- ============================================================
-- 1. PROFILES — one row per auth user
-- ============================================================
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Trader',
  timezone    text not null default 'UTC',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ============================================================
-- 2. MT5 CONNECTIONS — one connection per MT5 install/account
--    api_key_hash stores SHA-256 of the raw key (never plaintext)
-- ============================================================
create table if not exists public.mt5_connections (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references auth.users(id) on delete cascade,
  connection_id     text not null unique,          -- public unique ID the EA sends
  api_key_hash      text not null,                  -- sha256 hex of the raw key
  key_hint          text not null,                  -- e.g. "tlk_...a1b2" for display
  name              text not null default 'MT5 Terminal',
  status            text not null default 'active' check (status in ('active','disabled','expired','revoked')),
  expires_at        timestamptz,
  -- Verified MT5 account binding (filled on first verified heartbeat)
  account_login     bigint,
  account_server    text,
  account_company   text,
  account_currency  text,
  account_leverage  bigint,
  verified          boolean not null default false,
  verified_at       timestamptz,
  -- Live status
  ea_version        text,
  terminal_version  text,
  last_heartbeat    timestamptz,
  synced_deals      bigint not null default 0,
  ip_address        inet,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create index if not exists idx_connections_user on public.mt5_connections(user_id);
create index if not exists idx_connections_connection_id on public.mt5_connections(connection_id);

-- ============================================================
-- 3. DEALS — every MT5 deal record, user-scoped.
--    UNIQUE(connection_id, ticket) guarantees idempotent startup sync.
-- ============================================================
create table if not exists public.deals (
  id             bigserial primary key,
  user_id        uuid not null references auth.users(id) on delete cascade,
  connection_id  text not null references public.mt5_connections(connection_id) on delete cascade,
  ticket         bigint not null,
  time           bigint not null,
  order_id       bigint,
  position_id    bigint,
  symbol         text,
  magic          bigint,
  type           text,
  entry          text,
  volume         double precision,
  price          double precision,
  sl             double precision,
  tp             double precision,
  profit         double precision,
  commission     double precision,
  swap           double precision,
  fee            double precision,
  comment        text,
  reason         text,
  received_at    bigint not null default (extract(epoch from now()))::bigint,
  constraint deals_conn_ticket_unique unique (connection_id, ticket)
);

create index if not exists idx_deals_user_time on public.deals(user_id, time desc);
create index if not exists idx_deals_user_symbol on public.deals(user_id, symbol);
create index if not exists idx_deals_conn on public.deals(connection_id);

-- ============================================================
-- 4. HEARTBEATS — append-only live status log per connection
-- ============================================================
create table if not exists public.heartbeats (
  id               bigserial primary key,
  user_id          uuid not null references auth.users(id) on delete cascade,
  connection_id    text not null references public.mt5_connections(connection_id) on delete cascade,
  time             bigint not null,
  terminal         text,
  ea_version       text,
  terminal_version text,
  account_login    bigint,
  account_server   text,
  account_company  text,
  account_currency text,
  balance          double precision,
  equity           double precision,
  margin           double precision,
  margin_free      double precision,
  margin_level     double precision,
  leverage         bigint,
  synced_deals     bigint,
  created_at       timestamptz not null default now()
);

create index if not exists idx_heartbeats_user_time on public.heartbeats(user_id, time desc);
create index if not exists idx_heartbeats_conn on public.heartbeats(connection_id, time desc);

-- ============================================================
-- 5. NOTIFICATIONS — in-app notification history (read/unread)
-- ============================================================
create table if not exists public.notifications (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  type        text not null,             -- trade_closed, daily_loss, drawdown, mt5_disconnect, margin, system
  title       text not null,
  body        text not null,
  severity    text not null default 'info' check (severity in ('info','warning','critical')),
  data        jsonb,
  read        boolean not null default false,
  created_at  timestamptz not null default now()
);

create index if not exists idx_notifications_user on public.notifications(user_id, created_at desc);
create index if not exists idx_notifications_unread on public.notifications(user_id, read);

-- ============================================================
-- 6. SETTINGS — per-user alert thresholds & preferences
-- ============================================================
create table if not exists public.settings (
  user_id              uuid primary key references auth.users(id) on delete cascade,
  daily_loss_limit     numeric not null default 250,
  daily_profit_alert   numeric not null default 100,
  equity_drop_pct      numeric not null default 5,
  big_trade_threshold  numeric not null default 500,
  daily_loss_pct       numeric not null default 2,
  margin_warning_pct   numeric not null default 200,
  quiet_hours_enabled  boolean not null default false,
  quiet_hours_start    text not null default '22:00',
  quiet_hours_end      text not null default '08:00',
  notify_email         boolean not null default false,
  notify_telegram      boolean not null default false,
  notify_push          boolean not null default true,
  notify_new_trade     boolean not null default true,
  notify_closed_trade  boolean not null default true,
  notify_tp_sl         boolean not null default true,
  notify_large_loss    boolean not null default true,
  notify_daily_loss    boolean not null default true,
  notify_drawdown      boolean not null default true,
  notify_disconnect    boolean not null default true,
  notify_margin        boolean not null default true,
  email                text,
  telegram_chat_id     text,
  updated_at           timestamptz not null default now()
);

-- ============================================================
-- 7. AUDIT LOGS — logins, connection creation, key rotation, sync failures
-- ============================================================
create table if not exists public.audit_logs (
  id          bigserial primary key,
  user_id     uuid references auth.users(id) on delete set null,
  action      text not null,      -- login, signup, connection_created, key_rotated, connection_revoked, sync_failure, export
  detail      jsonb,
  ip          inet,
  created_at  timestamptz not null default now()
);

create index if not exists idx_audit_user on public.audit_logs(user_id, created_at desc);

-- ============================================================
-- Helper: auto-create profile & default settings on signup
-- ============================================================
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(nullif(new.raw_user_meta_data->>'display_name', ''), 'Trader'))
  on conflict (id) do nothing;

  insert into public.settings (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  insert into public.audit_logs (user_id, action, detail)
  values (new.id, 'signup', jsonb_build_object('email', new.email));

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- ============================================================
-- Helper: update updated_at
-- ============================================================
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated on public.profiles;
create trigger trg_profiles_updated before update on public.profiles
  for each row execute procedure public.touch_updated_at();

drop trigger if exists trg_connections_updated on public.mt5_connections;
create trigger trg_connections_updated before update on public.mt5_connections
  for each row execute procedure public.touch_updated_at();

drop trigger if exists trg_settings_updated on public.settings;
create trigger trg_settings_updated before update on public.settings
  for each row execute procedure public.touch_updated_at();

-- ============================================================
-- ROW LEVEL SECURITY
-- ============================================================
alter table public.profiles          enable row level security;
alter table public.mt5_connections   enable row level security;
alter table public.deals             enable row level security;
alter table public.heartbeats        enable row level security;
alter table public.notifications     enable row level security;
alter table public.settings          enable row level security;
alter table public.audit_logs        enable row level security;

-- --- profiles: users manage their own profile ---
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select using (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update using (auth.uid() = id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
  for insert with check (auth.uid() = id);

-- --- mt5_connections: users manage their own connections ---
drop policy if exists "connections_select_own" on public.mt5_connections;
create policy "connections_select_own" on public.mt5_connections
  for select using (auth.uid() = user_id);

drop policy if exists "connections_insert_own" on public.mt5_connections;
create policy "connections_insert_own" on public.mt5_connections
  for insert with check (auth.uid() = user_id);

drop policy if exists "connections_update_own" on public.mt5_connections;
create policy "connections_update_own" on public.mt5_connections
  for update using (auth.uid() = user_id);

drop policy if exists "connections_delete_own" on public.mt5_connections;
create policy "connections_delete_own" on public.mt5_connections
  for delete using (auth.uid() = user_id);

-- --- deals: users read/insert their own deals ---
drop policy if exists "deals_select_own" on public.deals;
create policy "deals_select_own" on public.deals
  for select using (auth.uid() = user_id);

drop policy if exists "deals_insert_own" on public.deals;
create policy "deals_insert_own" on public.deals
  for insert with check (auth.uid() = user_id);

-- --- heartbeats: users read their own ---
drop policy if exists "heartbeats_select_own" on public.heartbeats;
create policy "heartbeats_select_own" on public.heartbeats
  for select using (auth.uid() = user_id);

-- --- notifications: users manage their own ---
drop policy if exists "notifications_select_own" on public.notifications;
create policy "notifications_select_own" on public.notifications
  for select using (auth.uid() = user_id);

drop policy if exists "notifications_update_own" on public.notifications;
create policy "notifications_update_own" on public.notifications
  for update using (auth.uid() = user_id);

drop policy if exists "notifications_delete_own" on public.notifications;
create policy "notifications_delete_own" on public.notifications
  for delete using (auth.uid() = user_id);

-- --- settings: users manage their own ---
drop policy if exists "settings_select_own" on public.settings;
create policy "settings_select_own" on public.settings
  for select using (auth.uid() = user_id);

drop policy if exists "settings_update_own" on public.settings;
create policy "settings_update_own" on public.settings
  for update using (auth.uid() = user_id);

drop policy if exists "settings_insert_own" on public.settings;
create policy "settings_insert_own" on public.settings
  for insert with check (auth.uid() = user_id);

-- --- audit_logs: users read their own (service role writes) ---
drop policy if exists "audit_select_own" on public.audit_logs;
create policy "audit_select_own" on public.audit_logs
  for select using (auth.uid() = user_id);

-- ============================================================
-- Service-role bypass: the server (Vercel API) uses the service
-- role key which bypasses RLS automatically. MT5 endpoint writes
-- (deals/heartbeats) are also done via service role after the
-- connection key is verified in code.
-- ============================================================

