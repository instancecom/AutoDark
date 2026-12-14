-- Scheduled email campaigns, per-recipient provider references and Resend engagement events.
alter table public.email_campaigns
  add column if not exists opened_count integer not null default 0 check (opened_count >= 0),
  add column if not exists clicked_count integer not null default 0 check (clicked_count >= 0),
  add column if not exists bounced_count integer not null default 0 check (bounced_count >= 0);

alter table public.email_campaigns add constraint email_campaigns_id_user_unique unique (id, user_id);

create table if not exists public.email_campaign_recipients (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  campaign_id uuid not null,
  contact_id uuid not null,
  provider_email_id text not null,
  status text not null default 'accepted' check (status in ('accepted','sent','delivered','opened','clicked','bounced','complained')),
  delivered_at timestamptz,
  opened_at timestamptz,
  clicked_at timestamptz,
  bounced_at timestamptz,
  created_at timestamptz not null default now(),
  unique (provider_email_id),
  foreign key (campaign_id, user_id) references public.email_campaigns(id, user_id) on delete cascade,
  foreign key (contact_id, user_id) references public.email_contacts(id, user_id) on delete cascade
);
create index if not exists email_campaign_recipients_campaign_idx
  on public.email_campaign_recipients(user_id, campaign_id);
alter table public.email_campaign_recipients enable row level security;
drop policy if exists "Users read own campaign recipients" on public.email_campaign_recipients;
create policy "Users read own campaign recipients" on public.email_campaign_recipients
  for select to authenticated using (auth.uid() = user_id);
grant select on public.email_campaign_recipients to authenticated;
revoke insert, update, delete on public.email_campaign_recipients from anon, authenticated;

create table if not exists public.email_provider_events (
  id uuid primary key default gen_random_uuid(),
  provider_event_id text not null unique,
  provider_email_id text not null,
  event_type text not null,
  occurred_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
alter table public.email_provider_events enable row level security;
revoke all on public.email_provider_events from public, anon, authenticated;

create or replace function public.guard_email_campaign_delivery_fields()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    if tg_op = 'INSERT' and (
      new.status <> 'draft' or new.accepted_count <> 0 or new.delivered_count <> 0
      or new.opened_count <> 0 or new.clicked_count <> 0 or new.bounced_count <> 0
      or new.sent_at is not null
    ) then
      raise exception 'O estado de envio da campanha só pode ser alterado pelo servidor.';
    end if;
    if tg_op = 'UPDATE' and (
      new.status is distinct from old.status
      or new.accepted_count is distinct from old.accepted_count
      or new.delivered_count is distinct from old.delivered_count
      or new.opened_count is distinct from old.opened_count
      or new.clicked_count is distinct from old.clicked_count
      or new.bounced_count is distinct from old.bounced_count
      or new.sent_at is distinct from old.sent_at
    ) then
      raise exception 'O estado de envio da campanha só pode ser alterado pelo servidor.';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists guard_email_campaign_delivery_fields on public.email_campaigns;
create trigger guard_email_campaign_delivery_fields
before insert or update on public.email_campaigns
for each row execute function public.guard_email_campaign_delivery_fields();
