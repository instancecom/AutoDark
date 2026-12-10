-- Render queue foundation for AutoDark Studio.
-- Run this migration in Lovable Cloud SQL editor before enabling the worker.

create table if not exists public.render_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  video_id uuid not null references public.videos(id) on delete cascade,
  source_bucket text not null default 'autodark-media',
  source_path text not null,
  output_bucket text not null default 'autodark-media',
  output_path text null,
  media_kind text not null check (media_kind in ('image', 'video')),
  platform text not null,
  format text not null,
  design jsonb not null,
  status text not null default 'queued' check (status in ('queued', 'processing', 'completed', 'failed', 'cancelled')),
  attempts integer not null default 0,
  error text null,
  created_at timestamptz not null default now(),
  started_at timestamptz null,
  completed_at timestamptz null,
  updated_at timestamptz not null default now()
);

create index if not exists render_jobs_queue_idx
  on public.render_jobs (status, media_kind, created_at)
  where status = 'queued';

create index if not exists render_jobs_user_created_idx
  on public.render_jobs (user_id, created_at desc);

alter table public.render_jobs enable row level security;

drop policy if exists "Users can view their own render jobs" on public.render_jobs;
create policy "Users can view their own render jobs"
  on public.render_jobs for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can create their own render jobs" on public.render_jobs;
create policy "Users can create their own render jobs"
  on public.render_jobs for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can cancel their own queued render jobs" on public.render_jobs;
create policy "Users can cancel their own queued render jobs"
  on public.render_jobs for update
  to authenticated
  using (auth.uid() = user_id and status = 'queued')
  with check (auth.uid() = user_id and status = 'cancelled');

comment on table public.render_jobs is
  'Fila de renderização do AutoDark Studio. O worker usa service role; usuários só consultam/criam/cancelam os próprios jobs.';
