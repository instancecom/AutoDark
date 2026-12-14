-- Support chatbots: tenant-owned bots, knowledge base, conversations and messages.
create table if not exists public.support_chatbots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 2 and 100),
  public_key text not null unique default replace(gen_random_uuid()::text, '-', ''),
  welcome_message text not null default 'Olá! Como posso ajudar?',
  primary_color text not null default '#6d5dfc' check (primary_color ~ '^#[0-9A-Fa-f]{6}$'),
  position text not null default 'right' check (position in ('right','left')),
  status text not null default 'draft' check (status in ('draft','active','paused')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);
create index if not exists support_chatbots_user_idx on public.support_chatbots(user_id, created_at desc);

create table if not exists public.support_chatbot_knowledge (
  id uuid primary key default gen_random_uuid(),
  chatbot_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 160),
  content text not null check (char_length(trim(content)) between 1 and 12000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (chatbot_id, user_id) references public.support_chatbots(id, user_id) on delete cascade
);
create index if not exists support_chatbot_knowledge_bot_idx on public.support_chatbot_knowledge(chatbot_id, created_at desc);

create table if not exists public.support_chatbot_conversations (
  id uuid primary key default gen_random_uuid(),
  chatbot_id uuid not null references public.support_chatbots(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  visitor_name text,
  visitor_email text,
  status text not null default 'open' check (status in ('open','closed','human')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (chatbot_id, user_id) references public.support_chatbots(id, user_id) on delete cascade
);
create index if not exists support_chatbot_conversations_user_idx on public.support_chatbot_conversations(user_id, updated_at desc);

create table if not exists public.support_chatbot_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  sender text not null check (sender in ('visitor','bot','agent')),
  content text not null check (char_length(trim(content)) between 1 and 8000),
  created_at timestamptz not null default now(),
  foreign key (conversation_id, user_id) references public.support_chatbot_conversations(id, user_id) on delete cascade
);
create index if not exists support_chatbot_messages_conversation_idx on public.support_chatbot_messages(conversation_id, created_at);

alter table public.support_chatbots enable row level security;
alter table public.support_chatbot_knowledge enable row level security;
alter table public.support_chatbot_conversations enable row level security;
alter table public.support_chatbot_messages enable row level security;

drop policy if exists "Users manage own support chatbots" on public.support_chatbots;
create policy "Users manage own support chatbots" on public.support_chatbots for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "Users manage own chatbot knowledge" on public.support_chatbot_knowledge;
create policy "Users manage own chatbot knowledge" on public.support_chatbot_knowledge for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "Users read own chatbot conversations" on public.support_chatbot_conversations;
create policy "Users read own chatbot conversations" on public.support_chatbot_conversations for select to authenticated using (auth.uid() = user_id);
drop policy if exists "Users update own chatbot conversations" on public.support_chatbot_conversations;
create policy "Users update own chatbot conversations" on public.support_chatbot_conversations for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "Users read own chatbot messages" on public.support_chatbot_messages;
create policy "Users read own chatbot messages" on public.support_chatbot_messages for select to authenticated using (auth.uid() = user_id);

grant select, insert, update, delete on public.support_chatbots to authenticated;
grant select, insert, update, delete on public.support_chatbot_knowledge to authenticated;
grant select, update on public.support_chatbot_conversations to authenticated;
grant select on public.support_chatbot_messages to authenticated;

-- Public visitors cannot query these tables directly. The server endpoint validates
-- public_key, enforces request limits, calls Groq and writes conversations with service_role.
