create table if not exists public.short_links (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  code text not null unique check (code ~ '^[a-zA-Z0-9_-]{3,40}$'),
  title text not null default '',
  destination_url text not null,
  variant_b_url text,
  is_active boolean not null default true,
  clicks_count bigint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_clicked_at timestamptz,
  constraint short_links_destination_url_valid check (destination_url ~* '^https?://'),
  constraint short_links_variant_url_valid check (variant_b_url is null or variant_b_url ~* '^https?://')
);
create index if not exists short_links_user_created_idx on public.short_links(user_id, created_at desc);
create table if not exists public.short_link_clicks (
  id uuid primary key default gen_random_uuid(),
  short_link_id uuid not null references public.short_links(id) on delete cascade,
  variant text not null default 'a' check (variant in ('a','b')),
  device_type text not null default 'other' check (device_type in ('mobile','desktop','tablet','other')),
  referrer text,
  clicked_at timestamptz not null default now()
);
create index if not exists short_link_clicks_link_date_idx on public.short_link_clicks(short_link_id, clicked_at desc);
alter table public.short_links enable row level security;
alter table public.short_link_clicks enable row level security;
drop policy if exists "Users manage own short links" on public.short_links;
create policy "Users manage own short links" on public.short_links for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "Users read clicks for own short links" on public.short_link_clicks;
create policy "Users read clicks for own short links" on public.short_link_clicks for select to authenticated using (
  exists (select 1 from public.short_links l where l.id = short_link_id and l.user_id = auth.uid())
);
grant select, insert, update, delete on public.short_links to authenticated;
grant select on public.short_link_clicks to authenticated;

create or replace function public.record_short_link_click(
  p_link_id uuid,
  p_variant text,
  p_device_type text,
  p_referrer text
) returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.short_link_clicks(short_link_id, variant, device_type, referrer)
  values (p_link_id, case when p_variant = 'b' then 'b' else 'a' end,
    case when p_device_type in ('mobile','desktop','tablet') then p_device_type else 'other' end,
    left(p_referrer, 500));
  update public.short_links
  set clicks_count = clicks_count + 1, last_clicked_at = now(), updated_at = now()
  where id = p_link_id and is_active = true;
end;
$$;
revoke all on function public.record_short_link_click(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.record_short_link_click(uuid, text, text, text) to service_role;
