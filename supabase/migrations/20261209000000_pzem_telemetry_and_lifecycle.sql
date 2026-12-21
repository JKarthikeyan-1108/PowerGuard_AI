-- PowerGuard Additive Migration: PZEM-004T Telemetry Columns, Meter Lifecycle Events, and App Role Helper
-- Extends public.power_logs, adds public.meter_lifecycle_events with strict RLS,
-- and provides public.current_user_app_role() reading app_metadata only.

-- 1. Extend public.power_logs with PZEM-004T metrics & provenance metadata
alter table public.power_logs
  add column if not exists cumulative_kwh numeric(12, 3),
  add column if not exists frequency numeric(5, 2),
  add column if not exists power_factor numeric(4, 3),
  add column if not exists provenance text not null default 'LIVE',
  add column if not exists is_duplicate boolean not null default false;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'power_logs_cumulative_kwh_check'
      and conrelid = 'public.power_logs'::regclass
  ) then
    alter table public.power_logs
      add constraint power_logs_cumulative_kwh_check
      check (cumulative_kwh is null or cumulative_kwh >= 0);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'power_logs_frequency_check'
      and conrelid = 'public.power_logs'::regclass
  ) then
    alter table public.power_logs
      add constraint power_logs_frequency_check
      check (frequency is null or (frequency >= 30 and frequency <= 70));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'power_logs_power_factor_check'
      and conrelid = 'public.power_logs'::regclass
  ) then
    alter table public.power_logs
      add constraint power_logs_power_factor_check
      check (power_factor is null or (power_factor >= 0 and power_factor <= 1));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'power_logs_provenance_check'
      and conrelid = 'public.power_logs'::regclass
  ) then
    alter table public.power_logs
      add constraint power_logs_provenance_check
      check (provenance in ('LIVE', 'SIMULATED', 'CACHED'));
  end if;
end $$;

create index if not exists idx_power_logs_device_recorded
  on public.power_logs(device_id, recorded_at desc);

-- Tighten authenticated insert privileges on power_logs to non-internal telemetry columns
revoke all on public.power_logs from public, anon, authenticated;
grant select, update, delete on public.power_logs to authenticated;
grant insert (
  device_id,
  voltage,
  current_amps,
  power_watts,
  cumulative_kwh,
  frequency,
  power_factor,
  provenance
) on public.power_logs to authenticated;
grant all on public.power_logs to service_role;

-- 2. Meter Lifecycle Events (restarts, counter resets, replacements, cycle boundaries)
create table if not exists public.meter_lifecycle_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  device_id uuid not null references public.devices(id) on delete cascade,
  event_type text not null check (
    event_type in ('DEVICE_RESTART', 'COUNTER_RESET', 'METER_REPLACEMENT', 'CYCLE_BOUNDARY')
  ),
  previous_cumulative_kwh numeric(12, 3) check (
    previous_cumulative_kwh is null or previous_cumulative_kwh >= 0
  ),
  new_baseline_kwh numeric(12, 3) check (
    new_baseline_kwh is null or new_baseline_kwh >= 0
  ),
  notes text,
  effective_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists idx_meter_lifecycle_events_user_effective
  on public.meter_lifecycle_events(user_id, effective_at desc);
create index if not exists idx_meter_lifecycle_events_device_effective
  on public.meter_lifecycle_events(device_id, effective_at desc);

revoke all on public.meter_lifecycle_events from public, anon, authenticated;
grant select, insert, update, delete on public.meter_lifecycle_events to authenticated;
grant all on public.meter_lifecycle_events to service_role;

alter table public.meter_lifecycle_events enable row level security;

create policy "meter_lifecycle_events_select_own"
  on public.meter_lifecycle_events
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "meter_lifecycle_events_insert_own"
  on public.meter_lifecycle_events
  for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1
      from public.devices d
      where d.id = meter_lifecycle_events.device_id
        and d.user_id = (select auth.uid())
    )
  );

create policy "meter_lifecycle_events_update_own"
  on public.meter_lifecycle_events
  for update
  to authenticated
  using (
    (select auth.uid()) = user_id
    and exists (
      select 1
      from public.devices d
      where d.id = meter_lifecycle_events.device_id
        and d.user_id = (select auth.uid())
    )
  )
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1
      from public.devices d
      where d.id = meter_lifecycle_events.device_id
        and d.user_id = (select auth.uid())
    )
  );

create policy "meter_lifecycle_events_delete_own"
  on public.meter_lifecycle_events
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- 3. App Role Helper reading app_metadata only (never user_metadata)
create or replace function public.current_user_app_role()
returns text
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(auth.jwt() -> 'app_metadata' ->> 'role', 'CONSUMER');
$$;

revoke all on function public.current_user_app_role() from public, anon;
grant execute on function public.current_user_app_role() to authenticated, service_role;
