create table if not exists public.bio_pages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{2,39}$'),
  name text not null default 'Minha página',
  headline text not null default '',
  description text not null default '',
  avatar_url text not null default '',
  background_color text not null default '#101827' check (background_color ~ '^#[0-9A-Fa-f]{6}$'),
  text_color text not null default '#FFFFFF' check (text_color ~ '^#[0-9A-Fa-f]{6}$'),
  button_color text not null default '#7C3AED' check (button_color ~ '^#[0-9A-Fa-f]{6}$'),
  links jsonb not null default '[]'::jsonb check (jsonb_typeof(links) = 'array'),
  is_published boolean not null default false,
  views_count bigint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists bio_pages_user_created_idx on public.bio_pages(user_id, created_at desc);
alter table public.bio_pages enable row level security;
drop policy if exists "Users manage own bio pages" on public.bio_pages;
create policy "Users manage own bio pages" on public.bio_pages for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "Public can view published bio pages" on public.bio_pages;
create policy "Public can view published bio pages" on public.bio_pages for select to anon, authenticated
  using (is_published = true);
grant select, insert, update, delete on public.bio_pages to authenticated;
grant select on public.bio_pages to anon;

create or replace function public.record_bio_page_view(p_slug text)
returns void language plpgsql security definer
set search_path = public, pg_temp
as $$
begin
  update public.bio_pages set views_count = views_count + 1, updated_at = updated_at
  where slug = p_slug and is_published = true;
end;
$$;
revoke all on function public.record_bio_page_view(text) from public;
grant execute on function public.record_bio_page_view(text) to anon, authenticated;
