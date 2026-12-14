create table if not exists public.ai_influencers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 60),
  description text not null default '',
  visual_prompt text not null,
  image_path text not null,
  heygen_avatar_id text,
  heygen_group_id text,
  avatar_status text not null default 'training' check (avatar_status in ('training','ready','failed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists ai_influencers_user_created_idx on public.ai_influencers(user_id,created_at desc);
alter table public.ai_influencers enable row level security;
drop policy if exists "Users manage own AI influencers" on public.ai_influencers;
create policy "Users manage own AI influencers" on public.ai_influencers for all to authenticated using (auth.uid()=user_id) with check (auth.uid()=user_id);
grant select,insert,update,delete on public.ai_influencers to authenticated;

create table if not exists public.ai_influencer_videos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  influencer_id uuid not null references public.ai_influencers(id) on delete cascade,
  product_name text not null,
  product_description text not null default '',
  script text not null,
  aspect_ratio text not null default '9:16' check (aspect_ratio in ('9:16','1:1','16:9')),
  status text not null default 'queued' check (status in ('queued','processing','completed','failed')),
  provider_video_id text,
  video_url text,
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists ai_influencer_videos_user_created_idx on public.ai_influencer_videos(user_id,created_at desc);
alter table public.ai_influencer_videos enable row level security;
drop policy if exists "Users manage own AI influencer videos" on public.ai_influencer_videos;
create policy "Users manage own AI influencer videos" on public.ai_influencer_videos for all to authenticated using (auth.uid()=user_id) with check (auth.uid()=user_id);
grant select,insert,update,delete on public.ai_influencer_videos to authenticated;
