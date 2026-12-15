-- Centralized metering, monthly quotas and provider budget controls.
-- All API usage is recorded server-side. Transactional Resend emails are intentionally excluded.

create table if not exists public.api_usage_limits (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  feature text not null,
  plan text not null check (plan in ('free','complete')),
  monthly_limit numeric(14,2) not null check (monthly_limit >= 0),
  unit text not null,
  enabled boolean not null default true,
  updated_at timestamptz not null default now(),
  unique(provider, feature, plan)
);

create table if not exists public.api_cost_settings (
  provider text not null,
  feature text not null,
  unit_cost_brl numeric(14,6) not null default 0 check (unit_cost_brl >= 0),
  monthly_budget_brl numeric(14,2) not null default 0 check (monthly_budget_brl >= 0),
  updated_at timestamptz not null default now(),
  primary key(provider, feature)
);

create table if not exists public.api_usage_reservations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null,
  feature text not null,
  unit text not null,
  reserved_quantity numeric(14,2) not null check (reserved_quantity > 0),
  usage_month date not null,
  idempotency_key text not null,
  status text not null default 'reserved' check (status in ('reserved','settled','released')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id, idempotency_key)
);
create index if not exists api_usage_reservations_period_idx
  on public.api_usage_reservations(provider, feature, usage_month, status);

create table if not exists public.api_usage_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  reservation_id uuid references public.api_usage_reservations(id) on delete set null,
  provider text not null,
  feature text not null,
  unit text not null,
  quantity numeric(14,2) not null check (quantity >= 0),
  estimated_cost_brl numeric(14,6) not null default 0,
  usage_month date not null,
  idempotency_key text not null,
  created_at timestamptz not null default now(),
  unique(user_id, idempotency_key)
);
create index if not exists api_usage_records_month_idx
  on public.api_usage_records(usage_month, provider, feature);
create index if not exists api_usage_records_user_month_idx
  on public.api_usage_records(user_id, usage_month);

-- Link asynchronous Higgsfield video jobs to their reserved quota.
alter table public.ai_influencer_videos
  add column if not exists usage_reservation_id uuid references public.api_usage_reservations(id) on delete set null;

alter table public.api_usage_limits enable row level security;
alter table public.api_cost_settings enable row level security;
alter table public.api_usage_reservations enable row level security;
alter table public.api_usage_records enable row level security;

drop policy if exists "Admins manage API usage limits" on public.api_usage_limits;
create policy "Admins manage API usage limits" on public.api_usage_limits
  for all to authenticated using (public.is_autodark_admin()) with check (public.is_autodark_admin());
drop policy if exists "Admins manage API cost settings" on public.api_cost_settings;
create policy "Admins manage API cost settings" on public.api_cost_settings
  for all to authenticated using (public.is_autodark_admin()) with check (public.is_autodark_admin());
drop policy if exists "Users read own API usage records" on public.api_usage_records;
create policy "Users read own API usage records" on public.api_usage_records
  for select to authenticated using (auth.uid() = user_id or public.is_autodark_admin());
drop policy if exists "Users read own API usage reservations" on public.api_usage_reservations;
create policy "Users read own API usage reservations" on public.api_usage_reservations
  for select to authenticated using (auth.uid() = user_id or public.is_autodark_admin());

grant select, insert, update, delete on public.api_usage_limits, public.api_cost_settings to authenticated;
grant select on public.api_usage_records, public.api_usage_reservations to authenticated;
grant all on public.api_usage_limits, public.api_cost_settings, public.api_usage_records, public.api_usage_reservations to service_role;

-- Initial limits are deliberately conservative and can be adjusted by the AutoDark admin.
insert into public.api_usage_limits(provider,feature,plan,monthly_limit,unit) values
  ('higgsfield','video_generation','free',5,'seconds'),
  ('higgsfield','video_generation','complete',15,'seconds'),
  ('higgsfield','character_generation','free',10,'requests'),
  ('higgsfield','character_generation','complete',50,'requests'),
  ('groq','script_generation','free',10000,'tokens'),
  ('groq','script_generation','complete',100000,'tokens'),
  ('groq','caption_variations','free',0,'tokens'),
  ('groq','caption_variations','complete',100000,'tokens'),
  ('groq','chatbot_messages','free',30000,'tokens'),
  ('groq','chatbot_messages','complete',300000,'tokens'),
  ('resend','email_marketing','free',500,'recipients'),
  ('resend','email_marketing','complete',5000,'recipients')
on conflict(provider,feature,plan) do nothing;

insert into public.api_cost_settings(provider,feature,unit_cost_brl,monthly_budget_brl) values
  ('higgsfield','video_generation',0,0),
  ('higgsfield','character_generation',0,0),
  ('groq','script_generation',0,0),
  ('groq','caption_variations',0,0),
  ('groq','chatbot_messages',0,0),
  ('resend','email_marketing',0,0)
on conflict(provider,feature) do nothing;

create or replace function public.reserve_api_usage(
  p_user_id uuid,
  p_provider text,
  p_feature text,
  p_quantity numeric,
  p_unit text,
  p_idempotency_key text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_plan text := 'free';
  v_status text := 'free';
  v_limit numeric;
  v_used numeric := 0;
  v_reserved numeric := 0;
  v_unit text;
  v_enabled boolean;
  v_cost numeric := 0;
  v_budget numeric := 0;
  v_month date := date_trunc('month', now())::date;
  v_reservation public.api_usage_reservations%rowtype;
  v_admin boolean := false;
begin
  if p_user_id is null or p_quantity is null or p_quantity <= 0
     or length(coalesce(p_idempotency_key,'')) < 8 then
    return jsonb_build_object('allowed',false,'reason','invalid_request');
  end if;

  select lower(coalesce(u.email,'')) = 'instance.com@gmail.com'
    into v_admin from auth.users u where u.id = p_user_id;
  if coalesce(v_admin,false) then
    v_plan := 'complete';
  else
    select p.plan,p.subscription_status into v_plan,v_status
      from public.profiles p where p.id = p_user_id;
    if coalesce(v_plan,'free') <> 'complete' or coalesce(v_status,'free') not in ('active','trialing') then
      v_plan := 'free';
    end if;
  end if;

  perform pg_advisory_xact_lock(hashtext(p_user_id::text || ':' || p_provider || ':' || p_feature || ':' || v_month::text));

  select * into v_reservation from public.api_usage_reservations
    where user_id=p_user_id and idempotency_key=p_idempotency_key;
  if found then
    if v_reservation.status in ('reserved','settled') then
      select coalesce(sum(quantity),0) into v_used from public.api_usage_records
        where user_id=p_user_id and provider=p_provider and feature=p_feature and usage_month=v_month;
      select coalesce(sum(reserved_quantity),0) into v_reserved from public.api_usage_reservations
        where user_id=p_user_id and provider=p_provider and feature=p_feature and usage_month=v_month and status='reserved';
      select monthly_limit,unit,enabled into v_limit,v_unit,v_enabled
        from public.api_usage_limits where provider=p_provider and feature=p_feature and plan=v_plan;
      return jsonb_build_object('allowed',true,'reservation_id',v_reservation.id,'limit',coalesce(v_limit,0),'used',v_used,'reserved',v_reserved,'remaining',greatest(0,coalesce(v_limit,0)-v_used-v_reserved),'duplicate',true);
    end if;
    return jsonb_build_object('allowed',false,'reason','idempotency_key_already_released');
  end if;

  select monthly_limit,unit,enabled into v_limit,v_unit,v_enabled
    from public.api_usage_limits where provider=p_provider and feature=p_feature and plan=v_plan;
  if not found or not coalesce(v_enabled,false) or v_unit <> p_unit then
    return jsonb_build_object('allowed',false,'reason','usage_limit_not_configured');
  end if;

  select coalesce(sum(quantity),0) into v_used from public.api_usage_records
    where user_id=p_user_id and provider=p_provider and feature=p_feature and usage_month=v_month;
  select coalesce(sum(reserved_quantity),0) into v_reserved from public.api_usage_reservations
    where user_id=p_user_id and provider=p_provider and feature=p_feature and usage_month=v_month and status='reserved';

  select unit_cost_brl,monthly_budget_brl into v_cost,v_budget
    from public.api_cost_settings where provider=p_provider and feature=p_feature;
  if coalesce(v_budget,0) > 0 then
    if (select coalesce(sum(estimated_cost_brl),0) from public.api_usage_records
        where provider=p_provider and feature=p_feature and usage_month=v_month)
       + (select coalesce(sum((r.reserved_quantity / case when r.unit='tokens' then 1000 else 1 end) * coalesce(c.unit_cost_brl,0)),0)
          from public.api_usage_reservations r left join public.api_cost_settings c
            on c.provider=r.provider and c.feature=r.feature
          where r.provider=p_provider and r.feature=p_feature and r.usage_month=v_month and r.status='reserved')
       + ((p_quantity / case when p_unit='tokens' then 1000 else 1 end) * coalesce(v_cost,0)) > v_budget then
      return jsonb_build_object('allowed',false,'reason','platform_budget_reached','limit',v_limit,'used',v_used,'remaining',greatest(0,v_limit-v_used-v_reserved));
    end if;
  end if;

  if not coalesce(v_admin,false) and v_used + v_reserved + p_quantity > v_limit then
    return jsonb_build_object('allowed',false,'reason','monthly_limit_reached','limit',v_limit,'used',v_used,'remaining',greatest(0,v_limit-v_used-v_reserved));
  end if;

  insert into public.api_usage_reservations(user_id,provider,feature,unit,reserved_quantity,usage_month,idempotency_key)
    values(p_user_id,p_provider,p_feature,p_unit,p_quantity,v_month,p_idempotency_key)
    returning * into v_reservation;

  return jsonb_build_object('allowed',true,'admin',coalesce(v_admin,false),'reservation_id',v_reservation.id,'limit',case when coalesce(v_admin,false) then -1 else v_limit end,'used',v_used,'reserved',v_reserved+p_quantity,'remaining',case when coalesce(v_admin,false) then -1 else greatest(0,v_limit-v_used-v_reserved-p_quantity) end);
end;
$$;

create or replace function public.settle_api_usage(p_reservation_id uuid,p_actual_quantity numeric)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reservation public.api_usage_reservations%rowtype;
  v_unit_cost numeric := 0;
  v_cost numeric := 0;
begin
  select * into v_reservation from public.api_usage_reservations where id=p_reservation_id for update;
  if not found then return jsonb_build_object('ok',false,'reason','reservation_not_found'); end if;
  if v_reservation.status='settled' then return jsonb_build_object('ok',true,'duplicate',true); end if;
  if v_reservation.status <> 'reserved' then return jsonb_build_object('ok',false,'reason','reservation_not_active'); end if;
  if p_actual_quantity is null or p_actual_quantity < 0 then return jsonb_build_object('ok',false,'reason','invalid_quantity'); end if;

  select unit_cost_brl into v_unit_cost from public.api_cost_settings
    where provider=v_reservation.provider and feature=v_reservation.feature;
  v_cost := round((p_actual_quantity / case when v_reservation.unit='tokens' then 1000 else 1 end) * coalesce(v_unit_cost,0),6);

  insert into public.api_usage_records(user_id,reservation_id,provider,feature,unit,quantity,estimated_cost_brl,usage_month,idempotency_key)
    values(v_reservation.user_id,v_reservation.id,v_reservation.provider,v_reservation.feature,v_reservation.unit,p_actual_quantity,v_cost,v_reservation.usage_month,'settled:'||v_reservation.id::text)
    on conflict(user_id,idempotency_key) do nothing;

  update public.api_usage_reservations set status='settled',updated_at=now() where id=v_reservation.id;
  return jsonb_build_object('ok',true,'quantity',p_actual_quantity,'estimated_cost_brl',v_cost);
end;
$$;

create or replace function public.release_api_usage(p_reservation_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.api_usage_reservations set status='released',updated_at=now()
    where id=p_reservation_id and status='reserved';
  return found;
end;
$$;

create or replace function public.admin_api_usage_overview()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare v_month date := date_trunc('month',now())::date;
begin
  if not public.is_autodark_admin() then raise exception 'Acesso não autorizado.'; end if;
  return jsonb_build_object(
    'month',v_month,
    'total_cost_brl',(select coalesce(sum(estimated_cost_brl),0) from public.api_usage_records where usage_month=v_month),
    'usage',(select coalesce(jsonb_agg(row_to_json(x)),'[]'::jsonb) from (
      select r.provider,r.feature,r.unit,sum(r.quantity) as quantity,sum(r.estimated_cost_brl) as estimated_cost_brl,count(distinct r.user_id) as users
      from public.api_usage_records r where r.usage_month=v_month group by r.provider,r.feature,r.unit order by r.provider,r.feature
    ) x),
    'limits',(select coalesce(jsonb_agg(row_to_json(x)),'[]'::jsonb) from (
      select l.provider,l.feature,l.plan,l.monthly_limit,l.unit,l.enabled
      from public.api_usage_limits l order by l.provider,l.feature,l.plan
    ) x),
    'costs',(select coalesce(jsonb_agg(row_to_json(x)),'[]'::jsonb) from (
      select c.provider,c.feature,c.unit_cost_brl,c.monthly_budget_brl,
        (select l.unit from public.api_usage_limits l where l.provider=c.provider and l.feature=c.feature limit 1) as unit
      from public.api_cost_settings c order by c.provider,c.feature
    ) x),
    'recent',(select coalesce(jsonb_agg(row_to_json(x)),'[]'::jsonb) from (
      select r.user_id,r.provider,r.feature,r.unit,r.quantity,r.estimated_cost_brl,r.created_at
      from public.api_usage_records r where r.usage_month=v_month order by r.created_at desc limit 50
    ) x),
    'top_users',(select coalesce(jsonb_agg(row_to_json(x)),'[]'::jsonb) from (
      select r.user_id,sum(r.estimated_cost_brl) as estimated_cost_brl,sum(r.quantity) as total_quantity,count(*) as operations
      from public.api_usage_records r where r.usage_month=v_month
      group by r.user_id order by sum(r.estimated_cost_brl) desc,sum(r.quantity) desc limit 10
    ) x)
  );
end;
$$;

revoke all on function public.reserve_api_usage(uuid,text,text,numeric,text,text) from public,authenticated;
revoke all on function public.settle_api_usage(uuid,numeric) from public,authenticated;
revoke all on function public.release_api_usage(uuid) from public,authenticated;
revoke all on function public.admin_api_usage_overview() from public,authenticated;
grant execute on function public.reserve_api_usage(uuid,text,text,numeric,text,text) to service_role;
grant execute on function public.settle_api_usage(uuid,numeric) to service_role;
grant execute on function public.release_api_usage(uuid) to service_role;
grant execute on function public.admin_api_usage_overview() to service_role,authenticated;
