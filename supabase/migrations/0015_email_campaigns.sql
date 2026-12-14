-- Email marketing workspace: each account owns its contacts, lists and campaigns.
create table if not exists public.email_lists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 100),
  description text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);
create index if not exists email_lists_user_idx on public.email_lists(user_id, created_at desc);

create table if not exists public.email_contacts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  email text not null,
  normalized_email text not null,
  first_name text not null default '',
  consent_status text not null default 'subscribed' check (consent_status in ('subscribed','unsubscribed','pending')),
  consented_at timestamptz,
  source text not null default 'manual' check (source in ('manual','csv','import')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, normalized_email),
  unique (id, user_id)
);
create index if not exists email_contacts_user_status_idx on public.email_contacts(user_id, consent_status, created_at desc);

create table if not exists public.email_list_contacts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  list_id uuid not null,
  contact_id uuid not null,
  created_at timestamptz not null default now(),
  unique (user_id, list_id, contact_id),
  foreign key (list_id, user_id) references public.email_lists(id, user_id) on delete cascade,
  foreign key (contact_id, user_id) references public.email_contacts(id, user_id) on delete cascade
);
create index if not exists email_list_contacts_list_idx on public.email_list_contacts(user_id, list_id);

create table if not exists public.email_campaigns (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  list_id uuid,
  name text not null check (char_length(trim(name)) between 1 and 140),
  subject text not null default '',
  preview_text text not null default '',
  body_text text not null default '',
  status text not null default 'draft' check (status in ('draft','ready','scheduled','sending','sent','failed','cancelled')),
  scheduled_at timestamptz,
  sent_at timestamptz,
  recipient_count integer not null default 0 check (recipient_count >= 0),
  accepted_count integer not null default 0 check (accepted_count >= 0),
  delivered_count integer not null default 0 check (delivered_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (list_id, user_id) references public.email_lists(id, user_id) on delete restrict
);
create index if not exists email_campaigns_user_idx on public.email_campaigns(user_id, updated_at desc);

-- RLS keeps every object private to its owner. Composite foreign keys prevent cross-tenant associations.
alter table public.email_lists enable row level security;
alter table public.email_contacts enable row level security;
alter table public.email_list_contacts enable row level security;
alter table public.email_campaigns enable row level security;

drop policy if exists "Users manage own email lists" on public.email_lists;
create policy "Users manage own email lists" on public.email_lists for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "Users manage own email contacts" on public.email_contacts;
create policy "Users manage own email contacts" on public.email_contacts for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "Users manage own email list contacts" on public.email_list_contacts;
create policy "Users manage own email list contacts" on public.email_list_contacts for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "Users manage own email campaigns" on public.email_campaigns;
create policy "Users manage own email campaigns" on public.email_campaigns for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

grant select, insert, update, delete on public.email_lists to authenticated;
grant select, insert, update, delete on public.email_contacts to authenticated;
grant select, insert, update, delete on public.email_list_contacts to authenticated;
grant select, insert, update, delete on public.email_campaigns to authenticated;

comment on table public.email_contacts is 'Contatos de e-mail pertencentes exclusivamente ao usuário; consent_status controla elegibilidade para campanhas.';
comment on table public.email_campaigns is 'Campanhas de e-mail isoladas por usuário; envios passam pelo provedor Resend e incluem descadastro individual.';

-- One-time, opaque unsubscribe links. Only trusted server-side code may read or mutate tokens.
create table if not exists public.email_unsubscribe_tokens (
  token uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  contact_id uuid not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '180 days'),
  foreign key (contact_id, user_id) references public.email_contacts(id, user_id) on delete cascade
);
alter table public.email_unsubscribe_tokens enable row level security;
revoke all on public.email_unsubscribe_tokens from public, anon, authenticated;

-- Campaign delivery state is writable only by the trusted server role.
create or replace function public.guard_email_campaign_delivery_fields()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    if tg_op = 'INSERT' and (
      new.status <> 'draft' or new.accepted_count <> 0 or new.delivered_count <> 0 or new.sent_at is not null
    ) then
      raise exception 'O estado de envio da campanha só pode ser alterado pelo servidor.';
    end if;
    if tg_op = 'UPDATE' and (
      new.status is distinct from old.status
      or new.accepted_count is distinct from old.accepted_count
      or new.delivered_count is distinct from old.delivered_count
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
