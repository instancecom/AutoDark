-- Visual automation builder foundation. Execution is intentionally gated until each connector has a live runtime.
create table if not exists public.automation_flows (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 2 and 120),
  description text not null default '',
  status text not null default 'draft' check (status in ('draft','ready','paused')),
  trigger_type text not null default 'manual',
  steps jsonb not null default '[]'::jsonb check (jsonb_typeof(steps) = 'array'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists automation_flows_user_updated_idx on public.automation_flows(user_id, updated_at desc);
alter table public.automation_flows enable row level security;
drop policy if exists "Users manage own automation flows" on public.automation_flows;
create policy "Users manage own automation flows" on public.automation_flows
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
grant select, insert, update, delete on public.automation_flows to authenticated;

create table if not exists public.automation_runs (
  id uuid primary key default gen_random_uuid(),
  flow_id uuid not null references public.automation_flows(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'queued' check (status in ('queued','running','completed','failed','cancelled')),
  trigger_payload jsonb not null default '{}'::jsonb,
  current_step_id text,
  error_message text,
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists automation_runs_user_created_idx on public.automation_runs(user_id, created_at desc);
create index if not exists automation_runs_flow_created_idx on public.automation_runs(flow_id, created_at desc);
alter table public.automation_runs enable row level security;
drop policy if exists "Users read own automation runs" on public.automation_runs;
create policy "Users read own automation runs" on public.automation_runs
  for select to authenticated using (auth.uid() = user_id);
grant select on public.automation_runs to authenticated;
