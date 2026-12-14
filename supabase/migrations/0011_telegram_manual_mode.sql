-- Enable Telegram manual-management mode without Edge Functions.
-- Users may add only their own destinations and create only their own queued publications.
drop policy if exists "Users insert own Telegram destinations" on public.telegram_destinations;
create policy "Users insert own Telegram destinations"
on public.telegram_destinations for insert to authenticated
with check (auth.uid() = user_id and status = 'disconnected' and bot_can_post = false);

drop policy if exists "Users insert own Telegram publications" on public.telegram_publications;
create policy "Users insert own Telegram publications"
on public.telegram_publications for insert to authenticated
with check (
  auth.uid() = user_id
  and status = 'queued'
  and exists (
    select 1 from public.telegram_destinations d
    where d.id = destination_id and d.user_id = auth.uid()
  )
);

grant insert on public.telegram_destinations to authenticated;
grant insert on public.telegram_publications to authenticated;
