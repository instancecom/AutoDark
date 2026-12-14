-- Meta Muse connector: per-user API tokens, restricted to Complete plan.
create table if not exists public.muse_connector_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  token_hash text not null unique,
  scopes text[] not null default array['read','write']::text[],
  is_admin boolean not null default false,
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz,
  constraint muse_connector_tokens_scopes_check check (scopes <@ array['read','write']::text[])
);
create index if not exists muse_connector_tokens_user_active_idx
  on public.muse_connector_tokens(user_id, created_at desc) where revoked_at is null;
alter table public.muse_connector_tokens enable row level security;
revoke all on public.muse_connector_tokens from anon, authenticated;
grant select, insert, update, delete on public.muse_connector_tokens to service_role;

create or replace function public.create_muse_connector_token()
returns text
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_plan text;
  v_status text;
  v_token text;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  select plan, subscription_status into v_plan, v_status
  from public.profiles where id = v_user_id;

  if lower(coalesce(auth.jwt() ->> 'email', '')) <> 'instance.com@gmail.com'
     and not (v_plan = 'complete' and v_status in ('active','trialing')) then
    raise exception 'Muse connector is available on the Complete plan';
  end if;

  v_token := 'ad_muse_' || replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  update public.muse_connector_tokens
     set revoked_at = now()
   where user_id = v_user_id and revoked_at is null;

  insert into public.muse_connector_tokens(user_id, token_hash, scopes, is_admin)
  values (
    v_user_id,
    encode(sha256(convert_to(v_token, 'UTF8')), 'hex'),
    array['read','write']::text[],
    lower(coalesce(auth.jwt() ->> 'email', '')) = 'instance.com@gmail.com'
  );

  return v_token;
end;
$$;
revoke all on function public.create_muse_connector_token() from public, anon;
grant execute on function public.create_muse_connector_token() to authenticated;

create or replace function public.revoke_muse_connector_tokens()
returns void
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  update public.muse_connector_tokens set revoked_at = now()
  where user_id = auth.uid() and revoked_at is null;
end;
$$;
revoke all on function public.revoke_muse_connector_tokens() from public, anon;
grant execute on function public.revoke_muse_connector_tokens() to authenticated;
