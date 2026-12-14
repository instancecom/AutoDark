-- Productivity workspace and Telegram recurring publication support.
create table if not exists public.content_snippets (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 kind text not null check (kind in ('caption','hashtag_set','telegram_template','publication_template')),
 title text not null, body text not null default '', tags text[] not null default '{}',
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists content_snippets_user_kind_idx on public.content_snippets(user_id,kind,updated_at desc);
alter table public.content_snippets enable row level security;
drop policy if exists "Users manage own content snippets" on public.content_snippets;
create policy "Users manage own content snippets" on public.content_snippets for all to authenticated using(auth.uid()=user_id) with check(auth.uid()=user_id);
grant select,insert,update,delete on public.content_snippets to authenticated;
create table if not exists public.content_ideas (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 title text not null, description text not null default '', platform text not null default 'both' check(platform in ('instagram','telegram','both')),
 status text not null default 'idea' check(status in ('idea','production','ready','published')),
 due_at timestamptz, tags text[] not null default '{}', created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists content_ideas_user_status_idx on public.content_ideas(user_id,status,updated_at desc);
alter table public.content_ideas enable row level security;
drop policy if exists "Users manage own content ideas" on public.content_ideas;
create policy "Users manage own content ideas" on public.content_ideas for all to authenticated using(auth.uid()=user_id) with check(auth.uid()=user_id);
grant select,insert,update,delete on public.content_ideas to authenticated;
create table if not exists public.workspace_preferences (
 user_id uuid primary key references auth.users(id) on delete cascade,
 weekly_goal integer not null default 5 check(weekly_goal between 1 and 100),
 monthly_goal integer not null default 20 check(monthly_goal between 1 and 500), updated_at timestamptz not null default now()
);
alter table public.workspace_preferences enable row level security;
drop policy if exists "Users manage own workspace preferences" on public.workspace_preferences;
create policy "Users manage own workspace preferences" on public.workspace_preferences for all to authenticated using(auth.uid()=user_id) with check(auth.uid()=user_id);
grant select,insert,update on public.workspace_preferences to authenticated;
alter table public.telegram_publications add column if not exists recurrence text not null default 'none' check(recurrence in ('none','daily','weekly','monthly'));
alter table public.telegram_publications add column if not exists recurrence_until timestamptz;
alter table public.telegram_publications add column if not exists template_id uuid references public.content_snippets(id) on delete set null;
