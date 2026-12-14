-- Store recurrence settings for Telegram publications and index the next due jobs.
alter table public.telegram_publications
  add column if not exists recurrence text not null default 'none',
  add column if not exists recurrence_until timestamptz;

alter table public.telegram_publications
  drop constraint if exists telegram_publications_recurrence_check;

alter table public.telegram_publications
  add constraint telegram_publications_recurrence_check
  check (recurrence in ('none','daily','weekly','monthly'));

create index if not exists telegram_publications_recurrence_due_idx
  on public.telegram_publications (scheduled_at)
  where status = 'queued';

comment on column public.telegram_publications.recurrence is
  'Intervalo de repetição da publicação: none, daily, weekly ou monthly.';
comment on column public.telegram_publications.recurrence_until is
  'Data limite opcional para gerar novas ocorrências da publicação recorrente.';
