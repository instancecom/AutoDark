-- AutoDark AI credit wallet layered over provider usage metering.
-- Credits are an internal product unit; provider tokens/costs remain private.

create table if not exists public.api_credit_plan_allowances (
  plan text primary key check (plan in ('free','complete')),
  monthly_credits integer not null check (monthly_credits >= 0),
  updated_at timestamptz not null default now()
);
insert into public.api_credit_plan_allowances(plan,monthly_credits) values
  ('free',1000),('complete',10000)
on conflict(plan) do nothing;

alter table public.api_usage_limits
  add column if not exists credit_cost_per_unit numeric(14,4) not null default 0
  check (credit_cost_per_unit >= 0);

-- Initial internal credit prices. Admin can adjust these independently of provider costs.
update public.api_usage_limits set credit_cost_per_unit = case
  when feature = 'video_generation' then 20
  when feature = 'character_generation' then 100
  when feature = 'script_generation' then 0.001
  when feature = 'caption_variations' then 0.001
  when feature = 'chatbot_messages' then 0.0002
  when feature = 'email_marketing' then 0.1
  else credit_cost_per_unit end;

create table if not exists public.api_credit_wallets (
  user_id uuid not null references auth.users(id) on delete cascade,
  usage_month date not null,
  plan text not null check (plan in ('free','complete')),
  allowance integer not null check (allowance >= 0),
  balance numeric(14,4) not null check (balance >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key(user_id,usage_month)
);
create table if not exists public.api_credit_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  usage_month date not null,
  reservation_id uuid references public.api_usage_reservations(id) on delete set null,
  entry_type text not null check (entry_type in ('monthly_grant','reserved','consumed','refund','adjustment')),
  amount numeric(14,4) not null,
  balance_after numeric(14,4) not null,
  description text not null,
  created_at timestamptz not null default now()
);
create index if not exists api_credit_ledger_user_month_idx
  on public.api_credit_ledger(user_id,usage_month,created_at desc);
alter table public.api_usage_reservations
  add column if not exists reserved_credits numeric(14,4) not null default 0;
alter table public.api_usage_records
  add column if not exists consumed_credits numeric(14,4) not null default 0;

alter table public.api_credit_plan_allowances enable row level security;
alter table public.api_credit_wallets enable row level security;
alter table public.api_credit_ledger enable row level security;
drop policy if exists "Admins manage credit plan allowances" on public.api_credit_plan_allowances;
create policy "Admins manage credit plan allowances" on public.api_credit_plan_allowances
  for all to authenticated using (public.is_autodark_admin()) with check (public.is_autodark_admin());
drop policy if exists "Users read own credit wallet" on public.api_credit_wallets;
create policy "Users read own credit wallet" on public.api_credit_wallets
  for select to authenticated using (auth.uid() = user_id or public.is_autodark_admin());
drop policy if exists "Users read own credit ledger" on public.api_credit_ledger;
create policy "Users read own credit ledger" on public.api_credit_ledger
  for select to authenticated using (auth.uid() = user_id or public.is_autodark_admin());
grant select,insert,update,delete on public.api_credit_plan_allowances to authenticated;
grant select on public.api_credit_wallets,public.api_credit_ledger to authenticated;
grant all on public.api_credit_plan_allowances,public.api_credit_wallets,public.api_credit_ledger to service_role;

-- Preserve the original provider quota implementation behind credit-aware wrappers.
alter function public.reserve_api_usage(uuid,text,text,numeric,text,text) rename to reserve_api_usage_quota;
alter function public.settle_api_usage(uuid,numeric) rename to settle_api_usage_quota;
alter function public.release_api_usage(uuid) rename to release_api_usage_quota;

create or replace function public.reserve_api_usage(
  p_user_id uuid,p_provider text,p_feature text,p_quantity numeric,p_unit text,p_idempotency_key text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_plan text := 'free';
  v_status text := 'free';
  v_month date := date_trunc('month',now())::date;
  v_allowance integer := 0;
  v_cost numeric := 0;
  v_credits numeric := 0;
  v_balance numeric := 0;
  v_wallet public.api_credit_wallets%rowtype;
  v_result jsonb;
  v_reservation_id uuid;
  v_admin boolean := false;
begin
  select lower(coalesce(email,''))='instance.com@gmail.com' into v_admin from auth.users where id=p_user_id;
  if coalesce(v_admin,false) then
    v_plan := 'complete';
  else
    select plan,subscription_status into v_plan,v_status from public.profiles where id=p_user_id;
    if coalesce(v_plan,'free') <> 'complete' or coalesce(v_status,'free') not in ('active','trialing') then v_plan := 'free'; end if;
  end if;
  select monthly_credits into v_allowance from public.api_credit_plan_allowances where plan=v_plan;
  insert into public.api_credit_wallets(user_id,usage_month,plan,allowance,balance)
    values(p_user_id,v_month,v_plan,coalesce(v_allowance,0),coalesce(v_allowance,0))
    on conflict(user_id,usage_month) do nothing;
  update public.api_credit_wallets
    set balance=greatest(0,balance+(coalesce(v_allowance,0)-allowance)),
        allowance=coalesce(v_allowance,0),plan=v_plan,updated_at=now()
    where user_id=p_user_id and usage_month=v_month and (plan<>v_plan or allowance<>coalesce(v_allowance,0));
  select * into v_wallet from public.api_credit_wallets where user_id=p_user_id and usage_month=v_month for update;
  select credit_cost_per_unit into v_cost from public.api_usage_limits
    where provider=p_provider and feature=p_feature and plan=v_plan;
  v_credits := round(coalesce(v_cost,0)*p_quantity,4);
  if not coalesce(v_admin,false) and v_wallet.balance < v_credits then
    return jsonb_build_object('allowed',false,'reason','credits_exhausted','credits_required',v_credits,'credits_balance',v_wallet.balance,'credits_remaining',v_wallet.balance);
  end if;

  v_result := public.reserve_api_usage_quota(p_user_id,p_provider,p_feature,p_quantity,p_unit,p_idempotency_key);
  if not coalesce((v_result->>'allowed')::boolean,false) then return v_result || jsonb_build_object('credits_balance',v_wallet.balance); end if;
  v_reservation_id := (v_result->>'reservation_id')::uuid;
  if not coalesce((v_result->>'duplicate')::boolean,false) then
    update public.api_usage_reservations set reserved_credits=v_credits where id=v_reservation_id;
    if not coalesce(v_admin,false) then
      update public.api_credit_wallets set balance=balance-v_credits,updated_at=now()
        where user_id=p_user_id and usage_month=v_month returning balance into v_balance;
      insert into public.api_credit_ledger(user_id,usage_month,reservation_id,entry_type,amount,balance_after,description)
        values(p_user_id,v_month,v_reservation_id,'reserved',-v_credits,v_balance,p_feature);
    else v_balance := v_wallet.balance; end if;
  else v_balance := v_wallet.balance; end if;
  return v_result || jsonb_build_object('credits_required',v_credits,'credits_balance',v_balance,'credits_remaining',v_balance,'credits_admin_bypass',coalesce(v_admin,false));
end; $$;

create or replace function public.settle_api_usage(p_reservation_id uuid,p_actual_quantity numeric)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_res public.api_usage_reservations%rowtype;
  v_cost numeric := 0;
  v_actual_credits numeric := 0;
  v_refund numeric := 0;
  v_balance numeric := 0;
  v_result jsonb;
begin
  select * into v_res from public.api_usage_reservations where id=p_reservation_id for update;
  if not found then return jsonb_build_object('ok',false,'reason','reservation_not_found'); end if;
  select credit_cost_per_unit into v_cost from public.api_usage_limits
    where provider=v_res.provider and feature=v_res.feature
      and plan=(select plan from public.api_credit_wallets where user_id=v_res.user_id and usage_month=v_res.usage_month);
  v_actual_credits := round(coalesce(v_cost,0)*greatest(0,p_actual_quantity),4);
  v_result := public.settle_api_usage_quota(p_reservation_id,p_actual_quantity);
  if not coalesce((v_result->>'ok')::boolean,false) or coalesce((v_result->>'duplicate')::boolean,false) then return v_result; end if;
  v_refund := greatest(0,v_res.reserved_credits-v_actual_credits);
  if v_refund > 0 then
    update public.api_credit_wallets set balance=balance+v_refund,updated_at=now()
      where user_id=v_res.user_id and usage_month=v_res.usage_month returning balance into v_balance;
    insert into public.api_credit_ledger(user_id,usage_month,reservation_id,entry_type,amount,balance_after,description)
      values(v_res.user_id,v_res.usage_month,p_reservation_id,'refund',v_refund,v_balance,'Ajuste após consumo real');
  else
    select balance into v_balance from public.api_credit_wallets where user_id=v_res.user_id and usage_month=v_res.usage_month;
  end if;
  update public.api_usage_records set consumed_credits=v_actual_credits where reservation_id=p_reservation_id;
  update public.api_credit_ledger
    set entry_type='consumed',amount=-v_actual_credits,balance_after=v_balance,description=v_res.feature,created_at=now()
    where reservation_id=p_reservation_id and entry_type='reserved';
  return v_result || jsonb_build_object('credits_consumed',v_actual_credits,'credits_refunded',v_refund,'credits_balance',v_balance);
end; $$;

create or replace function public.release_api_usage(p_reservation_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v_res public.api_usage_reservations%rowtype;
  v_balance numeric := 0;
  v_released boolean;
begin
  select * into v_res from public.api_usage_reservations where id=p_reservation_id for update;
  if not found or v_res.status <> 'reserved' then return false; end if;
  v_released := public.release_api_usage_quota(p_reservation_id);
  if v_released and v_res.reserved_credits > 0 then
    update public.api_credit_wallets set balance=balance+v_res.reserved_credits,updated_at=now()
      where user_id=v_res.user_id and usage_month=v_res.usage_month returning balance into v_balance;
    update public.api_credit_ledger
      set entry_type='refund',amount=v_res.reserved_credits,balance_after=v_balance,description='Operação não concluída · estorno',created_at=now()
      where reservation_id=p_reservation_id and entry_type='reserved';
  end if;
  return v_released;
end; $$;

create or replace function public.get_my_api_credits()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_month date := date_trunc('month',now())::date;
  v_plan text := 'free';
  v_status text := 'free';
  v_allowance integer := 0;
  v_admin boolean := false;
  v_wallet public.api_credit_wallets%rowtype;
begin
  if v_user is null then raise exception 'Não autenticado.'; end if;
  select lower(coalesce(email,''))='instance.com@gmail.com' into v_admin from auth.users where id=v_user;
  if coalesce(v_admin,false) then
    v_plan := 'complete';
  else
    select plan,subscription_status into v_plan,v_status from public.profiles where id=v_user;
    if coalesce(v_plan,'free') <> 'complete' or coalesce(v_status,'free') not in ('active','trialing') then v_plan := 'free'; end if;
  end if;
  select monthly_credits into v_allowance from public.api_credit_plan_allowances where plan=v_plan;
  insert into public.api_credit_wallets(user_id,usage_month,plan,allowance,balance)
    values(v_user,v_month,v_plan,coalesce(v_allowance,0),coalesce(v_allowance,0))
    on conflict(user_id,usage_month) do nothing;
  update public.api_credit_wallets
    set balance=greatest(0,balance+(coalesce(v_allowance,0)-allowance)),
        allowance=coalesce(v_allowance,0),plan=v_plan,updated_at=now()
    where user_id=v_user and usage_month=v_month and (plan<>v_plan or allowance<>coalesce(v_allowance,0));
  select * into v_wallet from public.api_credit_wallets where user_id=v_user and usage_month=v_month;
  return jsonb_build_object(
    'plan',v_wallet.plan,'allowance',v_wallet.allowance,'balance',v_wallet.balance,
    'used',greatest(0,v_wallet.allowance-v_wallet.balance),'month',v_wallet.usage_month,
    'history',(select coalesce(jsonb_agg(row_to_json(x)),'[]'::jsonb) from (
      select entry_type,amount,balance_after,description,created_at
      from public.api_credit_ledger where user_id=v_user and usage_month=v_month
      order by created_at desc limit 50
    ) x),
    'costs',(select coalesce(jsonb_agg(jsonb_build_object(
      'provider',l.provider,'feature',l.feature,'unit',l.unit,'credit_cost_per_unit',l.credit_cost_per_unit
    )),'[]'::jsonb) from public.api_usage_limits l where l.plan=v_plan and l.enabled=true)
  );
end; $$;

revoke all on function public.reserve_api_usage(uuid,text,text,numeric,text,text) from public,authenticated;
revoke all on function public.settle_api_usage(uuid,numeric) from public,authenticated;
revoke all on function public.release_api_usage(uuid) from public,authenticated;
revoke all on function public.get_my_api_credits() from public;
grant execute on function public.reserve_api_usage(uuid,text,text,numeric,text,text) to service_role;
grant execute on function public.settle_api_usage(uuid,numeric) to service_role;
grant execute on function public.release_api_usage(uuid) to service_role;
grant execute on function public.get_my_api_credits() to authenticated;
