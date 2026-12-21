-- PowerGuard Supabase Canonical Billing, Tariff, and Cycle Prediction Schema
-- Creates tariff_versions, tariff_slabs, tariff_audit_logs, bill_predictions, bills
-- with strict least-privilege grants, role-gated / owner-scoped RLS, and idempotent
-- TNPDCL-LT-IA-2026-V1 seed matching apps/server/src/modules/billing/tariff.engine.ts.

-- 1. Tariff Versions
create table if not exists public.tariff_versions (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  category text not null default 'LT-IA',
  status text not null check (status in ('DRAFT', 'APPROVED', 'SUPERSEDED')),
  verification_status text not null default 'PENDING_REGULATORY_VERIFICATION' check (
    verification_status in ('PENDING_REGULATORY_VERIFICATION', 'VERIFIED')
  ),
  regulatory_order_ref text,
  effective_from timestamptz not null default now(),
  fixed_charge_paise integer not null default 0 check (fixed_charge_paise >= 0),
  min_charge_paise integer not null default 0 check (min_charge_paise >= 0),
  currency text not null default 'INR',
  created_by uuid references auth.users(id) on delete set null,
  approved_by uuid references auth.users(id) on delete set null,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_tariff_versions_status_effective
  on public.tariff_versions(status, effective_from desc);
create index if not exists idx_tariff_versions_created_by
  on public.tariff_versions(created_by);
create index if not exists idx_tariff_versions_approved_by
  on public.tariff_versions(approved_by);

-- 2. Tariff Slabs
create table if not exists public.tariff_slabs (
  id uuid primary key default gen_random_uuid(),
  tariff_version_id uuid not null references public.tariff_versions(id) on delete cascade,
  bracket_type text not null check (bracket_type in ('LOW_UPTO_500', 'HIGH_ABOVE_500')),
  slab_order integer not null check (slab_order > 0),
  from_unit numeric(10, 3) not null check (from_unit >= 0),
  to_unit numeric(10, 3) check (to_unit is null or to_unit >= from_unit),
  rate_paise integer not null check (rate_paise >= 0),
  is_free_slab boolean not null default false,
  unique (tariff_version_id, bracket_type, slab_order)
);

create index if not exists idx_tariff_slabs_version_bracket
  on public.tariff_slabs(tariff_version_id, bracket_type, slab_order);

-- 3. Tariff Audit Logs (append-only admin audit trail)
create table if not exists public.tariff_audit_logs (
  id uuid primary key default gen_random_uuid(),
  tariff_version_id uuid not null references public.tariff_versions(id) on delete cascade,
  action text not null,
  actor_id uuid references auth.users(id) on delete set null,
  actor_role text not null,
  notes text,
  created_at timestamptz not null default now()
);

create index if not exists idx_tariff_audit_logs_version_created
  on public.tariff_audit_logs(tariff_version_id, created_at desc);
create index if not exists idx_tariff_audit_logs_actor_id
  on public.tariff_audit_logs(actor_id);

-- 4. Bill Predictions
create table if not exists public.bill_predictions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  device_id uuid not null references public.devices(id) on delete cascade,
  tariff_version_id uuid references public.tariff_versions(id) on delete set null,
  cycle_start timestamptz not null,
  cycle_end timestamptz not null,
  actual_consumed_kwh numeric(12, 3) not null check (actual_consumed_kwh >= 0),
  predicted_total_kwh numeric(12, 3) not null check (predicted_total_kwh >= 0),
  accrued_paise bigint not null check (accrued_paise >= 0),
  predicted_paise bigint not null check (predicted_paise >= 0),
  predicted_tariff_bracket text not null check (
    predicted_tariff_bracket in ('LOW_UPTO_500', 'HIGH_ABOVE_500')
  ),
  model_version text not null,
  threshold_units numeric(10, 3) not null default 500 check (threshold_units >= 0),
  crosses_500_cliff boolean not null default false,
  provenance text not null default 'LIVE' check (
    provenance in ('LIVE', 'SIMULATED', 'CACHED')
  ),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  check (cycle_end >= cycle_start)
);

create index if not exists idx_bill_predictions_device_created
  on public.bill_predictions(device_id, created_at desc);
create index if not exists idx_bill_predictions_user_cycle
  on public.bill_predictions(user_id, cycle_start);
create index if not exists idx_bill_predictions_tariff_version
  on public.bill_predictions(tariff_version_id);

-- 5. Bills (Provisional & Reconciled Cycle Bills)
create table if not exists public.bills (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  device_id uuid not null references public.devices(id) on delete cascade,
  tariff_version_id uuid references public.tariff_versions(id) on delete set null,
  cycle_start timestamptz not null,
  cycle_end timestamptz not null,
  actual_units_kwh numeric(12, 3) not null check (actual_units_kwh >= 0),
  computed_paise bigint not null check (computed_paise >= 0),
  official_bill_paise bigint check (official_bill_paise is null or official_bill_paise >= 0),
  variance_paise bigint,
  tariff_verification_status text not null default 'PENDING_REGULATORY_VERIFICATION' check (
    tariff_verification_status in ('PENDING_REGULATORY_VERIFICATION', 'VERIFIED')
  ),
  regulatory_order_ref text,
  status text not null default 'PROVISIONAL' check (status in ('PROVISIONAL', 'RECONCILED')),
  reconciled_at timestamptz,
  created_at timestamptz not null default now(),
  check (cycle_end >= cycle_start),
  unique (device_id, cycle_start, cycle_end)
);

create index if not exists idx_bills_device_created
  on public.bills(device_id, created_at desc);
create index if not exists idx_bills_user_cycle
  on public.bills(user_id, cycle_start);
create index if not exists idx_bills_tariff_version
  on public.bills(tariff_version_id);

-- 6. Strip default privileges and apply least-privilege role grants
revoke all on public.tariff_versions,
  public.tariff_slabs,
  public.tariff_audit_logs,
  public.bill_predictions,
  public.bills
from public, anon, authenticated;

grant select, insert, update, delete on public.tariff_versions to authenticated;
grant select, insert, update, delete on public.tariff_slabs to authenticated;
grant select, insert on public.tariff_audit_logs to authenticated;
grant select, insert, update, delete on public.bill_predictions to authenticated;
grant select, insert, update, delete on public.bills to authenticated;

grant all on public.tariff_versions,
  public.tariff_slabs,
  public.tariff_audit_logs,
  public.bill_predictions,
  public.bills
to service_role;

-- Enable Row-Level Security on all 5 tables
alter table public.tariff_versions enable row level security;
alter table public.tariff_slabs enable row level security;
alter table public.tariff_audit_logs enable row level security;
alter table public.bill_predictions enable row level security;
alter table public.bills enable row level security;

-- ── RLS Policies: public.tariff_versions ──────────────────────
create policy "tariff_versions_select_authenticated"
  on public.tariff_versions
  for select
  to authenticated
  using (true);

create policy "tariff_versions_insert_admin"
  on public.tariff_versions
  for insert
  to authenticated
  with check ((select public.current_user_app_role()) in ('ADMIN', 'SUPER_ADMIN'));

create policy "tariff_versions_update_admin"
  on public.tariff_versions
  for update
  to authenticated
  using ((select public.current_user_app_role()) in ('ADMIN', 'SUPER_ADMIN'))
  with check ((select public.current_user_app_role()) in ('ADMIN', 'SUPER_ADMIN'));

create policy "tariff_versions_delete_admin"
  on public.tariff_versions
  for delete
  to authenticated
  using ((select public.current_user_app_role()) in ('ADMIN', 'SUPER_ADMIN'));

-- ── RLS Policies: public.tariff_slabs ─────────────────────────
create policy "tariff_slabs_select_authenticated"
  on public.tariff_slabs
  for select
  to authenticated
  using (true);

create policy "tariff_slabs_insert_admin"
  on public.tariff_slabs
  for insert
  to authenticated
  with check ((select public.current_user_app_role()) in ('ADMIN', 'SUPER_ADMIN'));

create policy "tariff_slabs_update_admin"
  on public.tariff_slabs
  for update
  to authenticated
  using ((select public.current_user_app_role()) in ('ADMIN', 'SUPER_ADMIN'))
  with check ((select public.current_user_app_role()) in ('ADMIN', 'SUPER_ADMIN'));

create policy "tariff_slabs_delete_admin"
  on public.tariff_slabs
  for delete
  to authenticated
  using ((select public.current_user_app_role()) in ('ADMIN', 'SUPER_ADMIN'));

-- ── RLS Policies: public.tariff_audit_logs ────────────────────
create policy "tariff_audit_logs_select_admin"
  on public.tariff_audit_logs
  for select
  to authenticated
  using ((select public.current_user_app_role()) in ('ADMIN', 'SUPER_ADMIN'));

create policy "tariff_audit_logs_insert_admin"
  on public.tariff_audit_logs
  for insert
  to authenticated
  with check ((select public.current_user_app_role()) in ('ADMIN', 'SUPER_ADMIN'));

-- ── RLS Policies: public.bill_predictions ─────────────────────
create policy "bill_predictions_select_own_or_admin"
  on public.bill_predictions
  for select
  to authenticated
  using (
    (select auth.uid()) = user_id
    or (select public.current_user_app_role()) in ('ADMIN', 'SUPER_ADMIN')
  );

create policy "bill_predictions_insert_own"
  on public.bill_predictions
  for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1
      from public.devices d
      where d.id = bill_predictions.device_id
        and d.user_id = (select auth.uid())
    )
  );

create policy "bill_predictions_update_own"
  on public.bill_predictions
  for update
  to authenticated
  using (
    (select auth.uid()) = user_id
    and exists (
      select 1
      from public.devices d
      where d.id = bill_predictions.device_id
        and d.user_id = (select auth.uid())
    )
  )
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1
      from public.devices d
      where d.id = bill_predictions.device_id
        and d.user_id = (select auth.uid())
    )
  );

create policy "bill_predictions_delete_own"
  on public.bill_predictions
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- ── RLS Policies: public.bills ────────────────────────────────
create policy "bills_select_own_or_admin"
  on public.bills
  for select
  to authenticated
  using (
    (select auth.uid()) = user_id
    or (select public.current_user_app_role()) in ('ADMIN', 'SUPER_ADMIN')
  );

create policy "bills_insert_own"
  on public.bills
  for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1
      from public.devices d
      where d.id = bills.device_id
        and d.user_id = (select auth.uid())
    )
  );

create policy "bills_update_own"
  on public.bills
  for update
  to authenticated
  using (
    (select auth.uid()) = user_id
    and exists (
      select 1
      from public.devices d
      where d.id = bills.device_id
        and d.user_id = (select auth.uid())
    )
  )
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1
      from public.devices d
      where d.id = bills.device_id
        and d.user_id = (select auth.uid())
    )
  );

create policy "bills_delete_own"
  on public.bills
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- 7. Idempotent Seed: TNPDCL-LT-IA-2026-V1 matching tariff.engine.ts
do $$
declare
  v_tariff_id uuid;
begin
  insert into public.tariff_versions (
    code,
    category,
    status,
    verification_status,
    regulatory_order_ref,
    effective_from,
    fixed_charge_paise,
    min_charge_paise,
    currency
  )
  values (
    'TNPDCL-LT-IA-2026-V1',
    'LT-IA',
    'APPROVED',
    'PENDING_REGULATORY_VERIFICATION',
    'PENDING_TNERC_2026_TARIFF_AND_SUBSIDY_ORDER_VERIFICATION',
    '2026-01-01T00:00:00Z'::timestamptz,
    0,
    0,
    'INR'
  )
  on conflict (code) do nothing;

  select id into v_tariff_id
  from public.tariff_versions
  where code = 'TNPDCL-LT-IA-2026-V1';

  if v_tariff_id is not null then
    insert into public.tariff_slabs (
      tariff_version_id,
      bracket_type,
      slab_order,
      from_unit,
      to_unit,
      rate_paise,
      is_free_slab
    )
    values
      -- Branch 1: LOW_UPTO_500 (<= 500 units, 200 free units)
      (v_tariff_id, 'LOW_UPTO_500', 1, 0, 200, 0, true),
      (v_tariff_id, 'LOW_UPTO_500', 2, 201, 400, 470, false),
      (v_tariff_id, 'LOW_UPTO_500', 3, 401, 500, 630, false),
      -- Branch 2: HIGH_ABOVE_500 (> 500 units, 100 free units)
      (v_tariff_id, 'HIGH_ABOVE_500', 1, 0, 100, 0, true),
      (v_tariff_id, 'HIGH_ABOVE_500', 2, 101, 400, 470, false),
      (v_tariff_id, 'HIGH_ABOVE_500', 3, 401, 500, 630, false),
      (v_tariff_id, 'HIGH_ABOVE_500', 4, 501, 600, 840, false),
      (v_tariff_id, 'HIGH_ABOVE_500', 5, 601, 800, 945, false),
      (v_tariff_id, 'HIGH_ABOVE_500', 6, 801, 1000, 1050, false),
      (v_tariff_id, 'HIGH_ABOVE_500', 7, 1001, null, 1155, false)
    on conflict (tariff_version_id, bracket_type, slab_order) do nothing;
  end if;
end $$;
