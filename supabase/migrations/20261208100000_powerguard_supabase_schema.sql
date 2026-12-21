-- PowerGuard Supabase PostgreSQL Schema & Row-Level Security (RLS) Migration
-- Creates public.devices, public.power_logs, public.alerts, column protections,
-- strict per-user RLS policies, and Realtime publication setup.

create extension if not exists "pgcrypto";

-- 1. Registered ESP32 / Smart Meter Devices
create table if not exists public.devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  location text,
  max_wattage numeric(10, 2) check (max_wattage is null or max_wattage > 0),
  device_token_hash text unique not null,
  is_online boolean not null default false,
  last_seen_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_devices_user_id on public.devices(user_id);

-- 2. Telemetry Power Logs
create table if not exists public.power_logs (
  id bigint generated always as identity primary key,
  device_id uuid not null references public.devices(id) on delete cascade,
  voltage numeric(6, 2) not null check (voltage >= 0),
  current_amps numeric(6, 2) not null check (current_amps >= 0),
  power_watts numeric(8, 2) not null check (power_watts >= 0),
  recorded_at timestamptz not null default now()
);

create index if not exists idx_power_logs_device_recorded
  on public.power_logs(device_id, recorded_at desc);

-- 3. Overload & Outage Alerts
create table if not exists public.alerts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  device_id uuid not null references public.devices(id) on delete cascade,
  alert_type text not null,
  message text not null,
  resolved boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_alerts_user_created
  on public.alerts(user_id, created_at desc);
create index if not exists idx_alerts_device_id
  on public.alerts(device_id);

-- Safe view omitting device_token_hash for normal dashboard SELECT queries
create or replace view public.devices_public
with (security_invoker = true) as
select
  id,
  user_id,
  name,
  location,
  max_wattage,
  is_online,
  last_seen_at,
  created_at
from public.devices;

revoke all on public.devices_public from public, anon, authenticated;
grant select on public.devices_public to authenticated;

-- Strip default table-level grants before applying least-privilege column privileges
revoke all on public.devices, public.power_logs, public.alerts from public, anon, authenticated;

-- Prevent dashboard clients from reading or mutating device_token_hash directly while permitting insert/update
grant select (id, user_id, name, location, max_wattage, is_online, last_seen_at, created_at),
  insert (user_id, name, location, max_wattage, device_token_hash),
  update (name, location, max_wattage, is_online, last_seen_at),
  delete on public.devices to authenticated;

grant select, insert, update, delete on public.power_logs to authenticated;
grant select, insert, delete on public.alerts to authenticated;
grant update (resolved) on public.alerts to authenticated;

-- Enable Row-Level Security on all three tables
alter table public.devices enable row level security;
alter table public.power_logs enable row level security;
alter table public.alerts enable row level security;

-- ── RLS Policies: public.devices ──────────────────────────────
create policy "devices_select_own"
  on public.devices
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "devices_insert_own"
  on public.devices
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "devices_update_own"
  on public.devices
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "devices_delete_own"
  on public.devices
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- ── RLS Policies: public.power_logs ───────────────────────────
create policy "power_logs_select_own_device"
  on public.power_logs
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.devices d
      where d.id = power_logs.device_id
        and d.user_id = (select auth.uid())
    )
  );

create policy "power_logs_insert_own_device"
  on public.power_logs
  for insert
  to authenticated
  with check (
    exists (
      select 1
      from public.devices d
      where d.id = power_logs.device_id
        and d.user_id = (select auth.uid())
    )
  );

create policy "power_logs_update_own_device"
  on public.power_logs
  for update
  to authenticated
  using (
    exists (
      select 1
      from public.devices d
      where d.id = power_logs.device_id
        and d.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1
      from public.devices d
      where d.id = power_logs.device_id
        and d.user_id = (select auth.uid())
    )
  );

create policy "power_logs_delete_own_device"
  on public.power_logs
  for delete
  to authenticated
  using (
    exists (
      select 1
      from public.devices d
      where d.id = power_logs.device_id
        and d.user_id = (select auth.uid())
    )
  );

-- ── RLS Policies: public.alerts ───────────────────────────────
create policy "alerts_select_own"
  on public.alerts
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "alerts_insert_own"
  on public.alerts
  for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1
      from public.devices d
      where d.id = alerts.device_id
        and d.user_id = (select auth.uid())
    )
  );

create policy "alerts_update_own"
  on public.alerts
  for update
  to authenticated
  using (
    (select auth.uid()) = user_id
    and exists (
      select 1
      from public.devices d
      where d.id = alerts.device_id
        and d.user_id = (select auth.uid())
    )
  )
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1
      from public.devices d
      where d.id = alerts.device_id
        and d.user_id = (select auth.uid())
    )
  );

create policy "alerts_delete_own"
  on public.alerts
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- Enable Realtime replication for live alerts and telemetry charts
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'alerts'
    ) then
      alter publication supabase_realtime add table public.alerts;
    end if;
    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'power_logs'
    ) then
      alter publication supabase_realtime add table public.power_logs;
    end if;
  end if;
end $$;
