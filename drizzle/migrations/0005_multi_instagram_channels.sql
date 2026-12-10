-- Multi-channel Instagram support: one Meta authorization per connection,
-- multiple Instagram accounts per AutoDark user, and channel-scoped workspace data.
CREATE TABLE public.social_connections (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  platform text NOT NULL CHECK (platform = 'instagram'),
  client_business_id text,
  token_ciphertext text NOT NULL,
  encryption_subject text NOT NULL,
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON public.social_connections FROM authenticated, anon;
GRANT ALL ON public.social_connections TO service_role;
ALTER TABLE public.social_connections ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_social_connections_read ON public.social_connections
  FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY own_social_connections_delete ON public.social_connections
  FOR DELETE TO authenticated USING (user_id = auth.uid());

ALTER TABLE public.social_accounts
  ADD COLUMN connection_id uuid REFERENCES public.social_connections(id) ON DELETE SET NULL,
  ADD COLUMN paused boolean NOT NULL DEFAULT false;
CREATE INDEX social_accounts_connection ON public.social_accounts(connection_id);
CREATE INDEX social_connections_owner ON public.social_connections(user_id);

-- Preserve the existing authorization. Legacy ciphertext remains encrypted with
-- the user's ID as AES-GCM additional data, recorded in encryption_subject.
INSERT INTO public.social_connections
  (id, user_id, platform, client_business_id, token_ciphertext, encryption_subject, expires_at, updated_at)
SELECT gen_random_uuid(), user_id, 'instagram', client_business_id, token_ciphertext,
       user_id::text, expires_at, updated_at
FROM public.social_tokens WHERE platform = 'instagram';

UPDATE public.social_accounts a
SET connection_id = c.id
FROM public.social_connections c
WHERE c.user_id = a.user_id AND c.platform = a.platform
  AND a.platform = 'instagram' AND a.connection_id IS NULL;

ALTER TABLE public.videos ADD COLUMN channel_id uuid REFERENCES public.social_accounts(id) ON DELETE SET NULL;
ALTER TABLE public.frames ADD COLUMN channel_id uuid REFERENCES public.social_accounts(id) ON DELETE SET NULL;
ALTER TABLE public.weekly_slots ADD COLUMN channel_id uuid REFERENCES public.social_accounts(id) ON DELETE CASCADE;
ALTER TABLE public.weekly_slots DROP CONSTRAINT IF EXISTS weekly_slots_user_id_day_time_key;
ALTER TABLE public.publications ADD COLUMN channel_id uuid REFERENCES public.social_accounts(id) ON DELETE SET NULL;

-- Attach existing assets and schedules to the user's first connected Instagram
-- channel so the current workspace is preserved instead of appearing empty.
UPDATE public.social_accounts a SET paused = p.paused FROM public.profiles p WHERE p.id = a.user_id AND a.platform = 'instagram';
UPDATE public.videos v SET channel_id = a.id
FROM public.social_accounts a
WHERE a.user_id = v.user_id AND a.platform = 'instagram' AND a.status = 'connected'
  AND a.id = (SELECT a2.id FROM public.social_accounts a2
              WHERE a2.user_id = v.user_id AND a2.platform = 'instagram' AND a2.status = 'connected'
              ORDER BY a2.connected_at, a2.id LIMIT 1);
UPDATE public.frames f SET channel_id = a.id
FROM public.social_accounts a
WHERE a.user_id = f.user_id AND a.platform = 'instagram' AND a.status = 'connected'
  AND a.id = (SELECT a2.id FROM public.social_accounts a2
              WHERE a2.user_id = f.user_id AND a2.platform = 'instagram' AND a2.status = 'connected'
              ORDER BY a2.connected_at, a2.id LIMIT 1);
UPDATE public.weekly_slots s SET channel_id = a.id
FROM public.social_accounts a
WHERE a.user_id = s.user_id AND a.platform = 'instagram' AND a.status = 'connected'
  AND a.id = (SELECT a2.id FROM public.social_accounts a2
              WHERE a2.user_id = s.user_id AND a2.platform = 'instagram' AND a2.status = 'connected'
              ORDER BY a2.connected_at, a2.id LIMIT 1);
UPDATE public.publications p SET channel_id = a.id
FROM public.social_accounts a
WHERE a.user_id = p.user_id AND a.platform = 'instagram'
  AND a.provider_account_id = p.metadata->>'account_id';

DROP INDEX IF EXISTS public.unique_destination_slot;
CREATE UNIQUE INDEX unique_destination_slot
  ON public.publications(user_id, channel_id, platform, scheduled_at)
  WHERE status <> 'cancelled';
CREATE UNIQUE INDEX unique_channel_weekly_slot
  ON public.weekly_slots(user_id, channel_id, day, time);

-- Ensure channel references always belong to the same owner.
CREATE OR REPLACE FUNCTION public.guard_channel_ownership() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF NEW.channel_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.social_accounts a
    WHERE a.id = NEW.channel_id AND a.user_id = NEW.user_id AND a.platform = 'instagram'
  ) THEN RAISE EXCEPTION 'Canal inválido'; END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER guard_video_channel BEFORE INSERT OR UPDATE OF channel_id, user_id ON public.videos
  FOR EACH ROW EXECUTE FUNCTION public.guard_channel_ownership();
CREATE TRIGGER guard_frame_channel BEFORE INSERT OR UPDATE OF channel_id, user_id ON public.frames
  FOR EACH ROW EXECUTE FUNCTION public.guard_channel_ownership();
CREATE TRIGGER guard_slot_channel BEFORE INSERT OR UPDATE OF channel_id, user_id ON public.weekly_slots
  FOR EACH ROW EXECUTE FUNCTION public.guard_channel_ownership();
CREATE TRIGGER guard_publication_channel BEFORE INSERT OR UPDATE OF channel_id, user_id ON public.publications
  FOR EACH ROW EXECUTE FUNCTION public.guard_channel_ownership();

CREATE OR REPLACE FUNCTION public.store_instagram_connection(
  p_connection_id uuid, p_user_id uuid, p_ciphertext text, p_business_id text,
  p_expires_at timestamptz DEFAULT NULL, p_accounts jsonb DEFAULT '[]'::jsonb
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF jsonb_typeof(p_accounts) <> 'array' OR jsonb_array_length(p_accounts) = 0 THEN
    RAISE EXCEPTION 'No accounts';
  END IF;
  INSERT INTO public.social_connections
    (id, user_id, platform, token_ciphertext, encryption_subject, client_business_id, expires_at)
  VALUES (p_connection_id, p_user_id, 'instagram', p_ciphertext, p_connection_id::text, p_business_id, p_expires_at);

  INSERT INTO public.social_accounts
    (user_id, platform, provider_account_id, username, connection_id, status)
  SELECT p_user_id, 'instagram', a->>'id', a->>'username', p_connection_id, 'connected'
  FROM jsonb_array_elements(p_accounts) a
  ON CONFLICT (user_id, platform, provider_account_id)
  DO UPDATE SET username = EXCLUDED.username, connection_id = EXCLUDED.connection_id,
                status = 'connected', connected_at = now();

  -- Attach any pre-connection media to the first newly authorized channel.
  UPDATE public.videos SET channel_id = (
    SELECT id FROM public.social_accounts
    WHERE user_id = p_user_id AND provider_account_id = (p_accounts->0->>'id')
      AND platform = 'instagram' LIMIT 1
  ) WHERE user_id = p_user_id AND channel_id IS NULL;
  UPDATE public.frames SET channel_id = (
    SELECT id FROM public.social_accounts
    WHERE user_id = p_user_id AND provider_account_id = (p_accounts->0->>'id')
      AND platform = 'instagram' LIMIT 1
  ) WHERE user_id = p_user_id AND channel_id IS NULL;
  UPDATE public.weekly_slots SET channel_id = (
    SELECT id FROM public.social_accounts
    WHERE user_id = p_user_id AND provider_account_id = (p_accounts->0->>'id')
      AND platform = 'instagram' LIMIT 1
  ) WHERE user_id = p_user_id AND channel_id IS NULL;

  DELETE FROM public.social_connections c
  WHERE c.user_id = p_user_id AND c.id <> p_connection_id
    AND NOT EXISTS (SELECT 1 FROM public.social_accounts a WHERE a.connection_id = c.id);
END;
$$;
REVOKE ALL ON FUNCTION public.store_instagram_connection(uuid,uuid,text,text,timestamptz,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.store_instagram_connection(uuid,uuid,text,text,timestamptz,jsonb) TO service_role;

-- Drop the old single-token RPC; the legacy table is retained for rollback/audit.
DROP FUNCTION IF EXISTS public.store_instagram_connection(uuid,text,text,timestamptz,jsonb);

CREATE OR REPLACE FUNCTION public.cleanup_orphaned_social_connection()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF OLD.connection_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.social_accounts WHERE connection_id = OLD.connection_id
  ) THEN
    DELETE FROM public.social_connections
    WHERE id = OLD.connection_id AND user_id = OLD.user_id;
  END IF;
  RETURN OLD;
END;
$$;
CREATE TRIGGER cleanup_social_connection_after_account_delete
AFTER DELETE ON public.social_accounts
FOR EACH ROW EXECUTE FUNCTION public.cleanup_orphaned_social_connection();

CREATE OR REPLACE FUNCTION public.guard_video_state() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF current_user IN ('authenticated','anon') AND NEW.status IN ('approved','scheduled','published') THEN
    RAISE EXCEPTION 'A aprovação exige processamento e validação no servidor.';
  END IF;
  IF NEW.frame_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.frames f
    WHERE f.id = NEW.frame_id AND f.user_id = NEW.user_id
      AND f.channel_id IS NOT DISTINCT FROM NEW.channel_id
  ) THEN RAISE EXCEPTION 'Moldura inválida para este canal'; END IF;
  RETURN NEW;
END;
$$;
