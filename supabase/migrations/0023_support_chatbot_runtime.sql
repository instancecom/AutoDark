-- Extend support chatbots with domain restrictions and visitor contact fields.
alter table public.support_chatbots
  add column if not exists allowed_domains text[] not null default '{}';

alter table public.support_chatbot_conversations
  add column if not exists visitor_phone text;

create index if not exists support_chatbot_conversations_bot_updated_idx
  on public.support_chatbot_conversations(chatbot_id, updated_at desc);
