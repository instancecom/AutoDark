-- WhatsApp workspace: user-owned contacts, draft campaigns and reusable message templates.
create table if not exists public.whatsapp_contacts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 120),
  phone text not null check (phone ~ '^[0-9]{10,15}$'),
  consent_status text not null default 'subscribed' check (consent_status in ('subscribed','unsubscribed','pending')),
  consented_at timestamptz,
  source text not null default 'manual' check (source in ('manual','csv','import')),
  tags text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, phone),
  unique (id, user_id)
);
create index if not exists whatsapp_contacts_user_status_idx on public.whatsapp_contacts(user_id, consent_status, created_at desc);
create index if not exists whatsapp_contacts_tags_gin on public.whatsapp_contacts using gin(tags);

create table if not exists public.whatsapp_campaigns (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 140),
  message text not null default '',
  status text not null default 'draft' check (status in ('draft','scheduled','sending','sent','failed','cancelled')),
  scheduled_at timestamptz,
  recipient_count integer not null default 0 check (recipient_count >= 0),
  sent_count integer not null default 0 check (sent_count >= 0),
  delivered_count integer not null default 0 check (delivered_count >= 0),
  failed_count integer not null default 0 check (failed_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);
create index if not exists whatsapp_campaigns_user_idx on public.whatsapp_campaigns(user_id, updated_at desc);

create table if not exists public.whatsapp_templates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 100),
  category text not null check (category in ('AUTHENTICATION','UTILITY','MARKETING')),
  body text not null check (char_length(trim(body)) between 1 and 4096),
  status text not null default 'draft' check (status in ('draft','pending','approved','rejected')),
  meta_template_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists whatsapp_templates_user_idx on public.whatsapp_templates(user_id, updated_at desc);


create table if not exists public.whatsapp_activation_settings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  code_length integer not null default 6 check (code_length in (4,6,8)),
  code_expiry_minutes integer not null default 10 check (code_expiry_minutes in (5,10,15,30)),
  updated_at timestamptz not null default now()
);
alter table public.whatsapp_activation_settings enable row level security;
drop policy if exists "Users manage own WhatsApp activation settings" on public.whatsapp_activation_settings;
create policy "Users manage own WhatsApp activation settings" on public.whatsapp_activation_settings for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
grant select, insert, update, delete on public.whatsapp_activation_settings to authenticated;

alter table public.whatsapp_contacts enable row level security;
alter table public.whatsapp_campaigns enable row level security;
alter table public.whatsapp_templates enable row level security;\nalter table public.whatsapp_activation_settings enable row level security;

drop policy if exists "Users manage own WhatsApp contacts" on public.whatsapp_contacts;
create policy "Users manage own WhatsApp contacts" on public.whatsapp_contacts for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "Users manage own WhatsApp campaigns" on public.whatsapp_campaigns;
create policy "Users manage own WhatsApp campaigns" on public.whatsapp_campaigns for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "Users manage own WhatsApp templates" on public.whatsapp_templates;
create policy "Users manage own WhatsApp templates" on public.whatsapp_templates for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

grant select, insert, update, delete on public.whatsapp_contacts to authenticated;
grant select, insert, update, delete on public.whatsapp_campaigns to authenticated;
grant select, insert, update, delete on public.whatsapp_templates to authenticated;\ngrant select, insert, update, delete on public.whatsapp_activation_settings to authenticated;

-- Delivery counters and Meta approval metadata can only be changed by trusted server code.
create or replace function public.guard_whatsapp_campaign_fields()
returns trigger language plpgsql set search_path = '' as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    if tg_op = 'INSERT' and (
      new.status <> 'draft' or new.recipient_count <> 0 or new.sent_count <> 0
      or new.delivered_count <> 0 or new.failed_count <> 0
    ) then
      raise exception 'O status de envio é controlado pelo servidor.';
    end if;
    if tg_op = 'UPDATE' and (
      new.status is distinct from old.status
      or new.recipient_count is distinct from old.recipient_count
      or new.sent_count is distinct from old.sent_count
      or new.delivered_count is distinct from old.delivered_count
      or new.failed_count is distinct from old.failed_count
    ) then
      raise exception 'O status de envio é controlado pelo servidor.';
    end if;
  end if;
  return new;
end;
$$;
create or replace function public.guard_whatsapp_template_fields()
returns trigger language plpgsql set search_path = '' as $
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    if tg_op = 'INSERT' and (new.status <> 'draft' or new.meta_template_id is not null) then
      raise exception 'A aprovação dos modelos é controlada pelo servidor.';
    end if;
    if tg_op = 'UPDATE' and (
      new.status is distinct from old.status or new.meta_template_id is distinct from old.meta_template_id
    ) then
      raise exception 'A aprovação dos modelos é controlada pelo servidor.';
    end if;
  end if;
  return new;
end;
$;
drop trigger if exists guard_whatsapp_campaign_fields on public.whatsapp_campaigns;
create trigger guard_whatsapp_campaign_fields before insert or update on public.whatsapp_campaigns for each row execute function public.guard_whatsapp_campaign_fields();
drop trigger if exists guard_whatsapp_template_fields on public.whatsapp_templates;
create trigger guard_whatsapp_template_fields before insert or update on public.whatsapp_templates for each row execute function public.guard_whatsapp_template_fields();

-- Activation codes, connection credentials and delivery records are intentionally server-only
-- and will be added with the WhatsApp Edge Functions phase.
