create table if not exists public.ai_influencers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 60),
  description text not null default '',
  visual_prompt text not null,
  image_path text,
  higgsfield_request_id text,
  higgsfield_status_url text,
  avatar_status text not null default 'training' check (avatar_status in ('training','ready','failed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists ai_influencers_user_created_idx on public.ai_influencers(user_id,created_at desc);
alter table public.ai_influencers enable row level security;
drop policy if exists "Users manage own AI influencers" on public.ai_influencers;
create policy "Users manage own AI influencers" on public.ai_influencers for all to authenticated using (auth.uid()=user_id) with check (auth.uid()=user_id);
grant select,insert,update,delete on public.ai_influencers to authenticated;

create table if not exists public.ai_influencer_videos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  influencer_id uuid not null references public.ai_influencers(id) on delete cascade,
  product_name text not null,
  product_description text not null default '',
  script text not null,
  aspect_ratio text not null default '9:16' check (aspect_ratio in ('9:16','1:1','16:9')),
  duration_seconds integer not null default 5 check (duration_seconds in (5,10,15)),
  quota_month date not null default date_trunc('month',now())::date,
  quota_released boolean not null default false,
  quota_seconds integer not null default 5 check (quota_seconds in (5,10,15)),
  status text not null default 'queued' check (status in ('queued','processing','completed','failed')),
  provider_video_id text,
  provider_status_url text,
  video_path text,
  video_url text,
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists ai_influencer_videos_user_created_idx on public.ai_influencer_videos(user_id,created_at desc);
alter table public.ai_influencer_videos enable row level security;
drop policy if exists "Users manage own AI influencer videos" on public.ai_influencer_videos;
create policy "Users manage own AI influencer videos" on public.ai_influencer_videos for all to authenticated using (auth.uid()=user_id) with check (auth.uid()=user_id);
grant select,insert,update,delete on public.ai_influencer_videos to authenticated;

create table if not exists public.ai_influencer_monthly_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  usage_month date not null,
  seconds_used integer not null default 0 check (seconds_used >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, usage_month)
);
alter table public.ai_influencer_monthly_usage enable row level security;
drop policy if exists "Users read own AI influencer usage" on public.ai_influencer_monthly_usage;
create policy "Users read own AI influencer usage" on public.ai_influencer_monthly_usage for select to authenticated using (auth.uid()=user_id);
grant select on public.ai_influencer_monthly_usage to authenticated;

create or replace function public.get_ai_influencer_entitlement(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare v_plan text := 'free'; v_status text := 'free'; v_used integer := 0; v_limit integer := 5; v_characters integer := 0; v_character_limit integer := 1; v_month date := date_trunc('month', now())::date; v_admin boolean := false;
begin
  select lower(coalesce(u.email,''))='instance.com@gmail.com' into v_admin from auth.users u where u.id=p_user_id;
  if coalesce(v_admin,false) then return jsonb_build_object('is_admin',true,'plan','admin','video_seconds_used',0,'video_seconds_limit',-1,'characters_used',0,'characters_limit',-1); end if;
  select p.plan,p.subscription_status into v_plan,v_status from public.profiles p where p.id=p_user_id;
  if coalesce(v_plan,'free') <> 'complete' or coalesce(v_status,'free') not in ('active','trialing') then v_plan := 'free'; end if;
  if v_plan='complete' then v_limit:=15; v_character_limit:=5; end if;
  select coalesce(u.seconds_used,0) into v_used from public.ai_influencer_monthly_usage u where u.user_id=p_user_id and u.usage_month=v_month;
  select count(*)::integer into v_characters from public.ai_influencers i where i.user_id=p_user_id;
  return jsonb_build_object('is_admin',false,'plan',v_plan,'video_seconds_used',coalesce(v_used,0),'video_seconds_limit',v_limit,'characters_used',v_characters,'characters_limit',v_character_limit);
end;
$$;

create or replace function public.reserve_ai_influencer_video(p_user_id uuid, p_seconds integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare v_entitlement jsonb; v_month date := date_trunc('month', now())::date; v_used integer; v_limit integer; v_seconds integer := greatest(1,least(coalesce(p_seconds,5),15));
begin
  v_entitlement := public.get_ai_influencer_entitlement(p_user_id);
  if (v_entitlement->>'is_admin')::boolean then return jsonb_build_object('allowed',true,'video_seconds_used',0,'video_seconds_limit',-1); end if;
  v_limit := (v_entitlement->>'video_seconds_limit')::integer;
  perform pg_advisory_xact_lock(hashtext(p_user_id::text || v_month::text));
  insert into public.ai_influencer_monthly_usage(user_id,usage_month,seconds_used)
  values(p_user_id,v_month,v_seconds)
  on conflict(user_id,usage_month) do update
    set seconds_used=public.ai_influencer_monthly_usage.seconds_used+v_seconds,updated_at=now()
    where public.ai_influencer_monthly_usage.seconds_used+v_seconds <= v_limit
  returning seconds_used into v_used;
  if v_used is null then
    select seconds_used into v_used from public.ai_influencer_monthly_usage where user_id=p_user_id and usage_month=v_month;
    return jsonb_build_object('allowed',false,'video_seconds_used',coalesce(v_used,0),'video_seconds_limit',v_limit);
  end if;
  return jsonb_build_object('allowed',true,'video_seconds_used',v_used,'video_seconds_limit',v_limit);
end;
$$;

create or replace function public.release_ai_influencer_video(p_user_id uuid, p_video_id uuid default null, p_seconds integer default 5)
returns void
language plpgsql
security definer
set search_path = ''
as $body$
declare v_month date := date_trunc('month',now())::date; v_released boolean := true; v_seconds integer := greatest(1,least(coalesce(p_seconds,5),15));
begin
  if p_video_id is not null then
    update public.ai_influencer_videos
      set quota_released=true,updated_at=now()
      where id=p_video_id and user_id=p_user_id and quota_released=false
      returning quota_month,quota_seconds into v_month,v_seconds;
    v_released := found;
  end if;
  if v_released then
    update public.ai_influencer_monthly_usage
      set seconds_used=greatest(0,seconds_used-v_seconds),updated_at=now()
      where user_id=p_user_id and usage_month=v_month;
  end if;
end;
$body$;

revoke all on function public.get_ai_influencer_entitlement(uuid) from public, authenticated;
revoke all on function public.reserve_ai_influencer_video(uuid,integer) from public, authenticated;
revoke all on function public.release_ai_influencer_video(uuid,uuid,integer) from public, authenticated;
grant execute on function public.get_ai_influencer_entitlement(uuid) to service_role;
grant execute on function public.reserve_ai_influencer_video(uuid,integer) to service_role;
grant execute on function public.release_ai_influencer_video(uuid,uuid,integer) to service_role;
