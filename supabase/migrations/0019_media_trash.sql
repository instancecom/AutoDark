-- Add recoverable deletion to Instagram media and visual frames.
alter table public.videos add column if not exists deleted_at timestamptz;
alter table public.frames add column if not exists deleted_at timestamptz;

create index if not exists videos_trash_owner_idx
  on public.videos(user_id, deleted_at desc) where deleted_at is not null;
create index if not exists frames_trash_owner_idx
  on public.frames(user_id, deleted_at desc) where deleted_at is not null;

comment on column public.videos.deleted_at is 'Data em que o arquivo foi movido para a lixeira; NULL indica arquivo ativo.';
comment on column public.frames.deleted_at is 'Data em que o modelo visual foi movido para a lixeira; NULL indica arquivo ativo.';
