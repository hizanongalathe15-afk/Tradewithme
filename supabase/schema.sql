-- ============================================================
-- TRADELOGGER — COMPLETE SUPABASE POSTGRESQL SCHEMA
-- Multi-user MT5 trade journal with ALL features
-- Run this in Supabase → SQL Editor
-- ============================================================

-- ============================================================
-- EXTENSIONS
-- ============================================================
create extension if not exists pgcrypto;
create extension if not exists "uuid-ossp";

-- ============================================================
-- 1. PROFILES — one row per auth user
-- ============================================================
create table if not exists public.profiles (
  id                    uuid primary key references auth.users(id) on delete cascade,
  display_name          text not null default 'Trader',
  avatar_url            text,
  timezone              text not null default 'UTC',
  bio                   text,
  trading_experience    text check (trading_experience in ('beginner','intermediate','advanced','professional')),
  risk_tolerance        text check (risk_tolerance in ('conservative','moderate','aggressive')),
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

-- ============================================================
-- 2. MT5 CONNECTIONS — one connection per MT5 install/account
-- ============================================================
create table if not exists public.mt5_connections (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid not null references auth.users(id) on delete cascade,
  connection_id         text not null unique,
  api_key_hash          text not null,
  key_hint              text not null,
  name                  text not null default 'MT5 Terminal',
  status                text not null default 'active' check (status in ('active','disabled','expired','revoked')),
  expires_at            timestamptz,
  account_login         bigint,
  account_server        text,
  account_company       text,
  account_currency      text default 'USD',
  account_leverage      bigint default 100,
  verified              boolean not null default false,
  verified_at           timestamptz,
  ea_version            text,
  terminal_version      text,
  last_heartbeat        timestamptz,
  synced_deals          bigint not null default 0,
  ip_address            inet,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

create index if not exists idx_connections_user on public.mt5_connections(user_id);
create index if not exists idx_connections_connection_id on public.mt5_connections(connection_id);
create index if not exists idx_connections_status on public.mt5_connections(status);

-- ============================================================
-- 3. DEALS — every MT5 deal record
-- ============================================================
create table if not exists public.deals (
  id                    bigserial primary key,
  user_id               uuid not null references auth.users(id) on delete cascade,
  connection_id         text not null references public.mt5_connections(connection_id) on delete cascade,
  strategy_id           uuid,
  ticket                bigint not null,
  time                  bigint not null,
  order_id              bigint,
  position_id           bigint,
  symbol                text,
  magic                 bigint,
  type                  text check (type in ('buy','sell','buy_limit','sell_limit','buy_stop','sell_stop','BUY','SELL')),
  entry                 text check (entry in ('in','out','IN','OUT','INOUT','OUT_BY')),
  volume                double precision,
  price                 double precision,
  sl                    double precision,
  tp                    double precision,
  profit                double precision,
  commission            double precision,
  swap                  double precision,
  fee                   double precision,
  comment               text,
  reason                text,
  entry_time            timestamptz,
  exit_time             timestamptz,
  duration_seconds      integer,
  grade                 text check (grade in ('A+','A','B','C','D','F')),
  grade_notes           text,
  received_at           bigint not null default (extract(epoch from now()))::bigint,
  created_at            timestamptz not null default now(),
  constraint deals_conn_ticket_unique unique (connection_id, ticket)
);

create index if not exists idx_deals_user_time on public.deals(user_id, time desc);
create index if not exists idx_deals_user_symbol on public.deals(user_id, symbol);
create index if not exists idx_deals_conn on public.deals(connection_id);
create index if not exists idx_deals_strategy on public.deals(strategy_id);
create index if not exists idx_deals_type on public.deals(type);
create index if not exists idx_deals_grade on public.deals(grade);

-- ============================================================
-- 4. HEARTBEATS — append-only live status log
-- ============================================================
create table if not exists public.heartbeats (
  id                    bigserial primary key,
  user_id               uuid not null references auth.users(id) on delete cascade,
  connection_id         text not null references public.mt5_connections(connection_id) on delete cascade,
  time                  bigint not null,
  terminal              text,
  ea_version            text,
  terminal_version      text,
  account_login         bigint,
  account_server        text,
  account_company       text,
  account_currency      text,
  balance               double precision,
  equity                double precision,
  margin                double precision,
  margin_free           double precision,
  margin_level          double precision,
  leverage              bigint,
  synced_deals          bigint,
  open_positions        integer default 0,
  floating_pl           double precision default 0,
  created_at            timestamptz not null default now()
);

create index if not exists idx_heartbeats_user_time on public.heartbeats(user_id, time desc);
create index if not exists idx_heartbeats_conn on public.heartbeats(connection_id, time desc);

-- ============================================================
-- 5. STRATEGIES — track different trading systems
-- ============================================================
create table if not exists public.strategies (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid not null references auth.users(id) on delete cascade,
  name                  text not null,
  description           text,
  risk_per_trade        numeric default 1.0,
  max_daily_loss        numeric,
  is_active             boolean not null default true,
  is_favorite           boolean not null default false,
  color                 text default '#6366f1',
  icon                  text,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

-- ============================================================
-- 6. TAGS — For categorizing trades (emotions, mistakes, etc.)
-- ============================================================
create table if not exists public.tags (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid not null references auth.users(id) on delete cascade,
  name                  text not null,
  color                 text not null default '#6366f1',
  type                  text not null default 'custom' check (type in ('emotion','mistake','strategy','setup','psychology','custom')),
  icon                  text,
  is_preset             boolean not null default false,
  created_at            timestamptz not null default now()
);

-- Many-to-many: deals <-> tags
create table if not exists public.deal_tags (
  deal_id               bigint not null references public.deals(id) on delete cascade,
  tag_id                uuid not null references public.tags(id) on delete cascade,
  primary key (deal_id, tag_id)
);

-- ============================================================
-- 7. TRADE NOTES / JOURNAL — Rich text notes per trade
-- ============================================================
create table if not exists public.trade_notes (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid not null references auth.users(id) on delete cascade,
  deal_id               bigint not null references public.deals(id) on delete cascade,
  content               text,
  content_rich          jsonb, -- For rich text editor
  emotion_pre           text check (emotion_pre in ('calm','excited','anxious','fearful','confident','greedy','patient','frustrated')),
  emotion_post          text check (emotion_post in ('calm','excited','anxious','fearful','confident','greedy','patient','frustrated')),
  confidence_level      integer check (confidence_level between 1 and 10),
  stress_level          integer check (stress_level between 1 and 10),
  sleep_quality         integer check (sleep_quality between 1 and 10),
  mistakes              text[],
  lessons_learned       text,
  trade_grade           text check (trade_grade in ('A+','A','B','C','D','F')),
  screenshots           text[],
  attachments           jsonb,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  unique (deal_id)
);

create index idx_trade_notes_user_deal on public.trade_notes(user_id, deal_id);

-- ============================================================
-- 8. PROP FIRM CHALLENGES — Track prop firm progress
-- ============================================================
create table if not exists public.prop_challenges (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid not null references auth.users(id) on delete cascade,
  firm_name             text not null check (firm_name in ('FTMO','MFF','TFT','FundingPips','The5ers','E8','Other')),
  account_size          numeric not null,
  profit_target         numeric not null,
  max_drawdown          numeric not null,
  daily_loss_limit      numeric not null,
  min_trading_days      integer not null,
  time_limit_days       integer not null,
  start_date            date not null,
  end_date              date,
  status                text not null default 'active' check (status in ('active','passed','failed','completed')),
  current_balance       numeric,
  current_equity        numeric,
  max_drawdown_hit      numeric,
  best_day              numeric,
  worst_day             numeric,
  days_traded           integer default 0,
  phase                 text check (phase in ('phase1','phase2','verification','funded')),
  notes                 text,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

create index idx_prop_challenges_user on public.prop_challenges(user_id);

-- ============================================================
-- 9. DAILY SUMMARIES — Pre-calculated stats for performance
-- ============================================================
create table if not exists public.daily_summaries (
  id                    bigserial primary key,
  user_id               uuid not null references auth.users(id) on delete cascade,
  date                  date not null,
  total_trades          integer not null default 0,
  winning_trades        integer not null default 0,
  losing_trades         integer not null default 0,
  net_profit            numeric not null default 0,
  gross_profit          numeric not null default 0,
  gross_loss            numeric not null default 0,
  profit_factor         numeric,
  win_rate              numeric,
  best_trade            numeric,
  worst_trade           numeric,
  avg_trade             numeric,
  max_drawdown          numeric,
  commission            numeric default 0,
  swap                  numeric default 0,
  best_symbol           text,
  worst_symbol          text,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  unique (user_id, date)
);

create index idx_daily_summaries_user_date on public.daily_summaries(user_id, date desc);

-- ============================================================
-- 10. WEEKLY SUMMARIES — For weekly performance
-- ============================================================
create table if not exists public.weekly_summaries (
  id                    bigserial primary key,
  user_id               uuid not null references auth.users(id) on delete cascade,
  week_start            date not null,
  week_end              date not null,
  total_trades          integer not null default 0,
  winning_trades        integer not null default 0,
  losing_trades         integer not null default 0,
  net_profit            numeric not null default 0,
  profit_factor         numeric,
  win_rate              numeric,
  max_drawdown          numeric,
  avg_daily_profit      numeric,
  best_day              date,
  worst_day             date,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  unique (user_id, week_start)
);

-- ============================================================
-- 11. MONTHLY SUMMARIES — For monthly performance
-- ============================================================
create table if not exists public.monthly_summaries (
  id                    bigserial primary key,
  user_id               uuid not null references auth.users(id) on delete cascade,
  month                 date not null, -- First day of month
  total_trades          integer not null default 0,
  winning_trades        integer not null default 0,
  losing_trades         integer not null default 0,
  net_profit            numeric not null default 0,
  profit_factor         numeric,
  win_rate              numeric,
  max_drawdown          numeric,
  avg_daily_profit      numeric,
  best_day              date,
  worst_day             date,
  growth_rate           numeric,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  unique (user_id, month)
);

-- ============================================================
-- 12. GOALS — Trading goals tracking
-- ============================================================
create table if not exists public.goals (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid not null references auth.users(id) on delete cascade,
  title                 text not null,
  description           text,
  target_value          numeric not null,
  current_value         numeric not null default 0,
  unit                  text not null default '$',
  type                  text not null check (type in ('profit','winrate','trades','drawdown','risk','consecutive_wins','monthly_target')),
  deadline              date,
  status                text not null default 'active' check (status in ('active','completed','failed')),
  progress              numeric default 0,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

create index idx_goals_user on public.goals(user_id);

-- ============================================================
-- 13. NOTIFICATIONS — In-app notification history
-- ============================================================
create table if not exists public.notifications (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid not null references auth.users(id) on delete cascade,
  type                  text not null check (type in ('trade_closed','daily_loss','weekly_loss','drawdown','mt5_disconnect','margin','system','goal_completed','challenge_update','new_trade')),
  title                 text not null,
  body                  text not null,
  severity              text not null default 'info' check (severity in ('info','warning','critical','success')),
  data                  jsonb,
  read                  boolean not null default false,
  created_at            timestamptz not null default now()
);

create index idx_notifications_user on public.notifications(user_id, created_at desc);
create index idx_notifications_unread on public.notifications(user_id, read);

-- ============================================================
-- 14. SETTINGS — Per-user alert thresholds & preferences
-- ============================================================
create table if not exists public.settings (
  user_id                uuid primary key references auth.users(id) on delete cascade,
  daily_loss_limit       numeric not null default 250,
  weekly_loss_limit      numeric not null default 1000,
  daily_profit_alert     numeric not null default 100,
  equity_drop_pct        numeric not null default 5,
  big_trade_threshold    numeric not null default 500,
  daily_loss_pct         numeric not null default 2,
  margin_warning_pct     numeric not null default 200,
  quiet_hours_enabled    boolean not null default false,
  quiet_hours_start      text not null default '22:00',
  quiet_hours_end        text not null default '08:00',
  notify_email           boolean not null default false,
  notify_telegram        boolean not null default false,
  notify_push            boolean not null default true,
  notify_new_trade       boolean not null default true,
  notify_closed_trade    boolean not null default true,
  notify_tp_sl           boolean not null default true,
  notify_large_loss      boolean not null default true,
  notify_daily_loss      boolean not null default true,
  notify_drawdown        boolean not null default true,
  notify_disconnect      boolean not null default true,
  notify_margin          boolean not null default true,
  notify_goal_completed  boolean not null default true,
  email                  text,
  telegram_chat_id       text,
  telegram_bot_token     text,
  pushbullet_api_key     text,
  dashboard_layout       jsonb, -- For drag-and-drop layout
  default_strategy_id    uuid,
  updated_at             timestamptz not null default now()
);

-- ============================================================
-- 15. EXPORTS — Track export history
-- ============================================================
create table if not exists public.exports (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid not null references auth.users(id) on delete cascade,
  export_type           text not null check (export_type in ('csv','excel','pdf','html','json','png')),
  filters               jsonb,
  file_url              text,
  file_size             bigint,
  status                text not null default 'processing' check (status in ('processing','completed','failed')),
  created_at            timestamptz not null default now(),
  completed_at          timestamptz
);

create index idx_exports_user on public.exports(user_id, created_at desc);

-- ============================================================
-- 16. BACKUPS — Track backup history
-- ============================================================
create table if not exists public.backups (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid not null references auth.users(id) on delete cascade,
  backup_type           text not null check (backup_type in ('manual','auto','cloud')),
  storage_location      text,
  file_url              text,
  file_size             bigint,
  status                text not null default 'processing' check (status in ('processing','completed','failed')),
  created_at            timestamptz not null default now()
);

-- ============================================================
-- 17. AUDIT LOGS — Logins, connection creation, key rotation, sync failures
-- ============================================================
create table if not exists public.audit_logs (
  id                    bigserial primary key,
  user_id               uuid references auth.users(id) on delete set null,
  action                text not null check (action in ('login','signup','logout','connection_created','key_rotated','connection_revoked','connection_deleted','account_mismatch','sync_success','sync_failure','export','backup','setting_change')),
  detail                jsonb,
  ip                    inet,
  user_agent            text,
  created_at            timestamptz not null default now()
);

create index idx_audit_user on public.audit_logs(user_id, created_at desc);

-- ============================================================
-- 18. CONTACT MESSAGES — Public contact form submissions
-- ============================================================
create table if not exists public.contact_messages (
  id                    bigserial primary key,
  name                  text not null,
  email                 text not null,
  subject               text not null default 'TradeLogger enquiry',
  message               text not null,
  ip                    inet,
  read                  boolean not null default false,
  created_at            timestamptz not null default now()
);

create index idx_contact_created on public.contact_messages(created_at desc);

-- ============================================================
-- 19. TRADING JOURNAL (Daily Log) — For life experiences
-- ============================================================
create table if not exists public.daily_journals (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid not null references auth.users(id) on delete cascade,
  date                  date not null,
  mood                  text check (mood in ('great','good','neutral','bad','terrible')),
  stress_level          integer check (stress_level between 1 and 10),
  sleep_quality         integer check (sleep_quality between 1 and 10),
  notes                 text,
  lessons_learned       text,
  goals_for_tomorrow    text,
  trading_plan_adhered  boolean,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  unique (user_id, date)
);

create index idx_daily_journals_user_date on public.daily_journals(user_id, date desc);

-- ============================================================
-- 20. WATCHLISTS — User's watchlist for monitoring
-- ============================================================
create table if not exists public.watchlists (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid not null references auth.users(id) on delete cascade,
  symbol                text not null,
  notes                 text,
  added_at              timestamptz not null default now(),
  unique (user_id, symbol)
);

-- ============================================================
-- HELPER: AUTO-CREATE PROFILE & SETTINGS ON SIGNUP
-- ============================================================
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  -- Create profile
  insert into public.profiles (id, display_name)
  values (
    new.id, 
    coalesce(nullif(new.raw_user_meta_data->>'display_name', ''), 'Trader')
  ) on conflict (id) do nothing;

  -- Create settings
  insert into public.settings (user_id)
  values (new.id) on conflict (user_id) do nothing;

  -- Log signup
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
-- HELPER: UPDATE UPDATED_AT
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

-- Apply to all tables with updated_at
do $$
declare
  tbl text;
begin
  for tbl in 
    select table_name 
    from information_schema.columns 
    where column_name = 'updated_at' 
    and table_schema = 'public'
  loop
    execute format('
      drop trigger if exists trg_%s_updated on public.%I;
      create trigger trg_%s_updated before update on public.%I
      for each row execute procedure public.touch_updated_at();
    ', tbl, tbl, tbl, tbl);
  end loop;
end;
$$;

-- ============================================================
-- HELPER: GENERATE API KEY FOR NEW CONNECTION
-- ============================================================
create or replace function public.generate_api_key()
returns text
language plpgsql
as $$
declare
  raw_key text;
  prefix text := 'tlk_';
begin
  raw_key := encode(gen_random_bytes(32), 'hex');
  return prefix || raw_key;
end;
$$;

-- ============================================================
-- HELPER: CREATE CONNECTION WITH API KEY
-- ============================================================
create or replace function public.create_mt5_connection(
  p_user_id uuid,
  p_connection_id text,
  p_name text default 'MT5 Terminal'
)
returns table (
  connection_id text,
  api_key text,
  api_key_hint text
)
language plpgsql
security definer
as $$
declare
  v_api_key text;
  v_api_key_hash text;
  v_key_hint text;
begin
  -- Generate API key
  v_api_key := public.generate_api_key();
  v_api_key_hash := encode(sha256(v_api_key::bytea), 'hex');
  v_key_hint := left(v_api_key, 10) || '...' || right(v_api_key, 4);
  
  -- Insert connection
  insert into public.mt5_connections (
    user_id,
    connection_id,
    api_key_hash,
    key_hint,
    name
  ) values (
    p_user_id,
    p_connection_id,
    v_api_key_hash,
    v_key_hint,
    coalesce(p_name, 'MT5 Terminal')
  );
  
  -- Log action
  insert into public.audit_logs (user_id, action, detail)
  values (p_user_id, 'connection_created', jsonb_build_object('connection_id', p_connection_id));
  
  -- Return the raw key (only time user sees it)
  return query select p_connection_id, v_api_key, v_key_hint;
end;
$$;

-- ============================================================
-- ROW LEVEL SECURITY
-- ============================================================
-- Enable RLS on all tables
do $$
declare
  tbl text;
begin
  for tbl in 
    select table_name 
    from information_schema.tables 
    where table_schema = 'public' 
    and table_name not in ('contact_messages') -- Contact form is public insert
  loop
    execute format('alter table public.%I enable row level security;', tbl);
  end loop;
end;
$$;

-- --- PROFILES ---
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select using (auth.uid() = id);
drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update using (auth.uid() = id);
drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
  for insert with check (auth.uid() = id);

-- --- MT5 CONNECTIONS ---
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

-- --- DEALS ---
drop policy if exists "deals_select_own" on public.deals;
create policy "deals_select_own" on public.deals
  for select using (auth.uid() = user_id);
drop policy if exists "deals_insert_own" on public.deals;
create policy "deals_insert_own" on public.deals
  for insert with check (auth.uid() = user_id);
drop policy if exists "deals_update_own" on public.deals;
create policy "deals_update_own" on public.deals
  for update using (auth.uid() = user_id);

-- --- STRATEGIES ---
drop policy if exists "strategies_select_own" on public.strategies;
create policy "strategies_select_own" on public.strategies
  for select using (auth.uid() = user_id);
drop policy if exists "strategies_insert_own" on public.strategies;
create policy "strategies_insert_own" on public.strategies
  for insert with check (auth.uid() = user_id);
drop policy if exists "strategies_update_own" on public.strategies;
create policy "strategies_update_own" on public.strategies
  for update using (auth.uid() = user_id);
drop policy if exists "strategies_delete_own" on public.strategies;
create policy "strategies_delete_own" on public.strategies
  for delete using (auth.uid() = user_id);

-- --- TAGS ---
drop policy if exists "tags_select_own" on public.tags;
create policy "tags_select_own" on public.tags
  for select using (auth.uid() = user_id);
drop policy if exists "tags_insert_own" on public.tags;
create policy "tags_insert_own" on public.tags
  for insert with check (auth.uid() = user_id);
drop policy if exists "tags_update_own" on public.tags;
create policy "tags_update_own" on public.tags
  for update using (auth.uid() = user_id);
drop policy if exists "tags_delete_own" on public.tags;
create policy "tags_delete_own" on public.tags
  for delete using (auth.uid() = user_id);

-- --- DEAL TAGS ---
drop policy if exists "deal_tags_select_own" on public.deal_tags;
create policy "deal_tags_select_own" on public.deal_tags
  for select using (auth.uid() = (select user_id from public.deals where id = deal_id));
drop policy if exists "deal_tags_insert_own" on public.deal_tags;
create policy "deal_tags_insert_own" on public.deal_tags
  for insert with check (auth.uid() = (select user_id from public.deals where id = deal_id));
drop policy if exists "deal_tags_delete_own" on public.deal_tags;
create policy "deal_tags_delete_own" on public.deal_tags
  for delete using (auth.uid() = (select user_id from public.deals where id = deal_id));

-- --- TRADE NOTES ---
drop policy if exists "trade_notes_select_own" on public.trade_notes;
create policy "trade_notes_select_own" on public.trade_notes
  for select using (auth.uid() = user_id);
drop policy if exists "trade_notes_insert_own" on public.trade_notes;
create policy "trade_notes_insert_own" on public.trade_notes
  for insert with check (auth.uid() = user_id);
drop policy if exists "trade_notes_update_own" on public.trade_notes;
create policy "trade_notes_update_own" on public.trade_notes
  for update using (auth.uid() = user_id);
drop policy if exists "trade_notes_delete_own" on public.trade_notes;
create policy "trade_notes_delete_own" on public.trade_notes
  for delete using (auth.uid() = user_id);

-- --- PROP CHALLENGES ---
drop policy if exists "prop_challenges_select_own" on public.prop_challenges;
create policy "prop_challenges_select_own" on public.prop_challenges
  for select using (auth.uid() = user_id);
drop policy if exists "prop_challenges_insert_own" on public.prop_challenges;
create policy "prop_challenges_insert_own" on public.prop_challenges
  for insert with check (auth.uid() = user_id);
drop policy if exists "prop_challenges_update_own" on public.prop_challenges;
create policy "prop_challenges_update_own" on public.prop_challenges
  for update using (auth.uid() = user_id);
drop policy if exists "prop_challenges_delete_own" on public.prop_challenges;
create policy "prop_challenges_delete_own" on public.prop_challenges
  for delete using (auth.uid() = user_id);

-- --- DAILY SUMMARIES ---
drop policy if exists "daily_summaries_select_own" on public.daily_summaries;
create policy "daily_summaries_select_own" on public.daily_summaries
  for select using (auth.uid() = user_id);
drop policy if exists "daily_summaries_insert_own" on public.daily_summaries;
create policy "daily_summaries_insert_own" on public.daily_summaries
  for insert with check (auth.uid() = user_id);
drop policy if exists "daily_summaries_update_own" on public.daily_summaries;
create policy "daily_summaries_update_own" on public.daily_summaries
  for update using (auth.uid() = user_id);

-- --- WEEKLY SUMMARIES ---
drop policy if exists "weekly_summaries_select_own" on public.weekly_summaries;
create policy "weekly_summaries_select_own" on public.weekly_summaries
  for select using (auth.uid() = user_id);

-- --- MONTHLY SUMMARIES ---
drop policy if exists "monthly_summaries_select_own" on public.monthly_summaries;
create policy "monthly_summaries_select_own" on public.monthly_summaries
  for select using (auth.uid() = user_id);

-- --- GOALS ---
drop policy if exists "goals_select_own" on public.goals;
create policy "goals_select_own" on public.goals
  for select using (auth.uid() = user_id);
drop policy if exists "goals_insert_own" on public.goals;
create policy "goals_insert_own" on public.goals
  for insert with check (auth.uid() = user_id);
drop policy if exists "goals_update_own" on public.goals;
create policy "goals_update_own" on public.goals
  for update using (auth.uid() = user_id);
drop policy if exists "goals_delete_own" on public.goals;
create policy "goals_delete_own" on public.goals
  for delete using (auth.uid() = user_id);

-- --- NOTIFICATIONS ---
drop policy if exists "notifications_select_own" on public.notifications;
create policy "notifications_select_own" on public.notifications
  for select using (auth.uid() = user_id);
drop policy if exists "notifications_update_own" on public.notifications;
create policy "notifications_update_own" on public.notifications
  for update using (auth.uid() = user_id);
drop policy if exists "notifications_delete_own" on public.notifications;
create policy "notifications_delete_own" on public.notifications
  for delete using (auth.uid() = user_id);

-- --- SETTINGS ---
drop policy if exists "settings_select_own" on public.settings;
create policy "settings_select_own" on public.settings
  for select using (auth.uid() = user_id);
drop policy if exists "settings_update_own" on public.settings;
create policy "settings_update_own" on public.settings
  for update using (auth.uid() = user_id);
drop policy if exists "settings_insert_own" on public.settings;
create policy "settings_insert_own" on public.settings
  for insert with check (auth.uid() = user_id);

-- --- AUDIT LOGS ---
drop policy if exists "audit_select_own" on public.audit_logs;
create policy "audit_select_own" on public.audit_logs
  for select using (auth.uid() = user_id);

-- --- DAILY JOURNALS ---
drop policy if exists "daily_journals_select_own" on public.daily_journals;
create policy "daily_journals_select_own" on public.daily_journals
  for select using (auth.uid() = user_id);
drop policy if exists "daily_journals_insert_own" on public.daily_journals;
create policy "daily_journals_insert_own" on public.daily_journals
  for insert with check (auth.uid() = user_id);
drop policy if exists "daily_journals_update_own" on public.daily_journals;
create policy "daily_journals_update_own" on public.daily_journals
  for update using (auth.uid() = user_id);
drop policy if exists "daily_journals_delete_own" on public.daily_journals;
create policy "daily_journals_delete_own" on public.daily_journals
  for delete using (auth.uid() = user_id);

-- --- WATCHLISTS ---
drop policy if exists "watchlists_select_own" on public.watchlists;
create policy "watchlists_select_own" on public.watchlists
  for select using (auth.uid() = user_id);
drop policy if exists "watchlists_insert_own" on public.watchlists;
create policy "watchlists_insert_own" on public.watchlists
  for insert with check (auth.uid() = user_id);
drop policy if exists "watchlists_delete_own" on public.watchlists;
create policy "watchlists_delete_own" on public.watchlists
  for delete using (auth.uid() = user_id);

-- --- CONTACT MESSAGES (public insert allowed) ---
drop policy if exists "contact_insert_public" on public.contact_messages;
create policy "contact_insert_public" on public.contact_messages
  for insert with check (true);

-- ============================================================
-- SUPABASE REALTIME — Publish tables for live UI updates
-- ============================================================
alter publication supabase_realtime add table public.deals;
alter publication supabase_realtime add table public.heartbeats;
alter publication supabase_realtime add table public.notifications;
alter publication supabase_realtime add table public.mt5_connections;
alter publication supabase_realtime add table public.daily_summaries;

-- ============================================================
-- PRESET TAGS — Common trading tags for new users
-- ============================================================
insert into public.tags (id, name, color, type, is_preset)
values 
  -- Emotions
  (gen_random_uuid(), 'Calm', '#22c55e', 'emotion', true),
  (gen_random_uuid(), 'FOMO', '#ef4444', 'emotion', true),
  (gen_random_uuid(), 'Greed', '#f59e0b', 'emotion', true),
  (gen_random_uuid(), 'Fear', '#8b5cf6', 'emotion', true),
  (gen_random_uuid(), 'Impatient', '#ec4899', 'emotion', true),
  (gen_random_uuid(), 'Confident', '#06b6d4', 'emotion', true),
  
  -- Mistakes
  (gen_random_uuid(), 'Moved SL', '#ef4444', 'mistake', true),
  (gen_random_uuid(), 'Oversized', '#f59e0b', 'mistake', true),
  (gen_random_uuid(), 'Revenge Trade', '#dc2626', 'mistake', true),
  (gen_random_uuid(), 'Chased Price', '#f97316', 'mistake', true),
  (gen_random_uuid(), 'Early Exit', '#8b5cf6', 'mistake', true),
  (gen_random_uuid(), 'No SL', '#b91c1c', 'mistake', true),
  (gen_random_uuid(), 'No Plan', '#991b1b', 'mistake', true),
  
  -- Setups
  (gen_random_uuid(), 'Breakout', '#3b82f6', 'setup', true),
  (gen_random_uuid(), 'Pullback', '#8b5cf6', 'setup', true),
  (gen_random_uuid(), 'Reversal', '#ec4899', 'setup', true),
  (gen_random_uuid(), 'Continuation', '#22c55e', 'setup', true),
  (gen_random_uuid(), 'Range', '#f59e0b', 'setup', true);

-- ============================================================
-- PRE-MADE STRATEGIES — Common trading strategies
-- ============================================================
insert into public.strategies (id, name, description, color, icon, is_active)
values 
  (gen_random_uuid(), 'Trend Following', 'Trade in direction of major trend', '#3b82f6', '📈', true),
  (gen_random_uuid(), 'Mean Reversion', 'Trade against extreme moves', '#8b5cf6', '🔄', true),
  (gen_random_uuid(), 'Breakout', 'Trade breakouts of key levels', '#22c55e', '🚀', true),
  (gen_random_uuid(), 'Scalping', 'Quick trades for small profits', '#f59e0b', '⚡', true),
  (gen_random_uuid(), 'Swing Trading', 'Hold for 2-5 days', '#ec4899', '📊', true),
  (gen_random_uuid(), 'News Trading', 'Trade based on economic news', '#ef4444', '📰', true),
  (gen_random_uuid(), 'Carry Trade', 'Earn interest rate differential', '#06b6d4', '💰', true),
  (gen_random_uuid(), 'Grid Trading', 'Buy/sell at predetermined levels', '#f97316', '📐', true),
  (gen_random_uuid(), 'Martingale', 'Double down on losses', '#b91c1c', '🎲', false),
  (gen_random_uuid(), 'Arbitrage', 'Price differences between markets', '#6366f1', '♟️', true);

-- ============================================================
-- VIEWS FOR QUICK STATS (Optional)
-- ============================================================
create or replace view public.vw_user_stats as
select 
  d.user_id,
  count(*) as total_trades,
  count(*) filter (where d.profit > 0) as winning_trades,
  count(*) filter (where d.profit < 0) as losing_trades,
  round((count(*) filter (where d.profit > 0)::numeric / nullif(count(*), 0) * 100), 2) as win_rate,
  coalesce(sum(d.profit), 0) as total_profit,
  coalesce(sum(d.profit) filter (where d.profit > 0), 0) as gross_profit,
  coalesce(abs(sum(d.profit) filter (where d.profit < 0))::numeric, 0) as gross_loss,
  coalesce(sum(d.profit) filter (where d.profit > 0) / nullif(abs(sum(d.profit) filter (where d.profit < 0))::numeric, 0), 0) as profit_factor,
  coalesce(round(avg(d.profit) filter (where d.profit > 0), 2), 0) as avg_win,
  coalesce(round(abs(avg(d.profit) filter (where d.profit < 0)), 2), 0) as avg_loss,
  coalesce(max(d.profit), 0) as best_trade,
  coalesce(min(d.profit), 0) as worst_trade
from public.deals d
group by d.user_id;

-- ============================================================
-- DONE! SCHEMA COMPLETE
-- ============================================================