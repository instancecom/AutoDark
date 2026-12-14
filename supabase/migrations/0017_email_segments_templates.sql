-- Contact segmentation and reusable email campaign templates.
alter table public.email_contacts
  add column if not exists tags text[] not null default '{}';

create index if not exists email_contacts_user_tags_gin
  on public.email_contacts using gin(tags);

create table if not exists public.email_campaign_templates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 100),
  subject text not null default '',
  preview_text text not null default '',
  body_text text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists email_campaign_templates_user_idx
  on public.email_campaign_templates(user_id, updated_at desc);
alter table public.email_campaign_templates enable row level security;
drop policy if exists "Users manage own email campaign templates" on public.email_campaign_templates;
create policy "Users manage own email campaign templates"
  on public.email_campaign_templates for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
grant select, insert, update, delete on public.email_campaign_templates to authenticated;
