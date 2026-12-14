-- Extend support chatbots with domain restrictions and visitor contact fields.
alter table public.support_chatbots
  add column if not exists allowed_domains text[] not null default '{}';

alter table public.support_chatbot_conversations
  add column if not exists visitor_phone text;

create index if not exists support_chatbot_conversations_bot_updated_idx
  on public.support_chatbot_conversations(chatbot_id, updated_at desc);

-- Allow the authenticated chatbot owner to send replies after taking over a conversation.
drop policy if exists "Owners reply to handed-off chatbot conversations" on public.support_chatbot_messages;
create policy "Owners reply to handed-off chatbot conversations"
  on public.support_chatbot_messages for insert to authenticated
  with check (
    auth.uid() = user_id
    and sender = 'agent'
    and exists (
      select 1 from public.support_chatbot_conversations c
      where c.id = conversation_id and c.user_id = auth.uid() and c.status = 'human'
    )
  );
grant insert on public.support_chatbot_messages to authenticated;
