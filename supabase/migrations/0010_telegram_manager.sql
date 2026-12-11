-- Telegram multi-destination publishing for AutoDark.
create table if not exists public.telegram_destinations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  chat_id text not null unique,
  chat_type text not null check (chat_type in ('group','supergroup','channel')),
  title text not null,
  username text,
  category text,
  status text not null default 'connected' check (status in ('connected','disconnected')),
  bot_can_post boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists telegram_destinations_user_idx on public.telegram_destinations(user_id, created_at desc);

create table if not exists public.telegram_connect_codes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  code_hash text not null unique,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists telegram_connect_codes_expiry_idx on public.telegram_connect_codes(expires_at) where used_at is null;

create table if not exists public.telegram_publications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  destination_id uuid not null references public.telegram_destinations(id) on delete cascade,
  content text not null default '',
  media_url text,
  media_type text check (media_type in ('photo','video')),
  scheduled_at timestamptz not null default now(),
  status text not null default 'queued' check (status in ('queued','processing','published','failed','cancelled')),
  provider_message_id text,
  error text,
  created_at timestamptz not null default now(),
  published_at timestamptz
);
create index if not exists telegram_publications_due_idx on public.telegram_publications(scheduled_at) where status='queued';
create index if not exists telegram_publications_user_idx on public.telegram_publications(user_id, created_at desc);

alter table public.telegram_destinations enable row level security;
alter table public.telegram_connect_codes enable row level security;
alter table public.telegram_publications enable row level security;

drop policy if exists "Users view own Telegram destinations" on public.telegram_destinations;
create policy "Users view own Telegram destinations" on public.telegram_destinations for select to authenticated using (auth.uid() = user_id);
drop policy if exists "Users update own Telegram destinations" on public.telegram_destinations;
create policy "Users update own Telegram destinations" on public.telegram_destinations for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "Users delete own Telegram destinations" on public.telegram_destinations;
create policy "Users delete own Telegram destinations" on public.telegram_destinations for delete to authenticated using (auth.uid() = user_id);

drop policy if exists "Users view own Telegram publications" on public.telegram_publications;
create policy "Users view own Telegram publications" on public.telegram_publications for select to authenticated using (auth.uid() = user_id);
drop policy if exists "Users cancel own queued Telegram publications" on public.telegram_publications;
create policy "Users cancel own queued Telegram publications" on public.telegram_publications for update to authenticated using (auth.uid() = user_id and status='queued') with check (auth.uid() = user_id and status in ('queued','cancelled'));

grant select, update, delete on public.telegram_destinations to authenticated;
grant select, update on public.telegram_publications to authenticated;
comment on table public.telegram_destinations is 'Grupos e canais Telegram conectados por cada usuário do AutoDark.';
comment on table public.telegram_connect_codes is 'Códigos temporários de vinculação; acesso somente pelo backend.';
comment on table public.telegram_publications is 'Fila e histórico de publicações Telegram, isolados por usuário.';
