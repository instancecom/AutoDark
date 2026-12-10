-- Store the Meta Login user identifier to process Meta data deletion callbacks safely.
ALTER TABLE public.social_connections
  ADD COLUMN IF NOT EXISTS meta_user_id text;

CREATE INDEX IF NOT EXISTS social_connections_meta_user
  ON public.social_connections(meta_user_id)
  WHERE meta_user_id IS NOT NULL;

-- Keep the Meta Login user ID alongside the encrypted authorization so deletion
-- callbacks can revoke exactly the authorizations belonging to that Meta user.
CREATE OR REPLACE FUNCTION public.store_instagram_connection(
  p_connection_id uuid, p_user_id uuid, p_ciphertext text, p_business_id text,
  p_expires_at timestamptz DEFAULT NULL, p_accounts jsonb DEFAULT '[]'::jsonb,
  p_meta_user_id text DEFAULT NULL
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF jsonb_typeof(p_accounts) <> 'array' OR jsonb_array_length(p_accounts) = 0 THEN
    RAISE EXCEPTION 'No accounts';
  END IF;
  INSERT INTO public.social_connections
    (id, user_id, platform, token_ciphertext, encryption_subject, client_business_id, meta_user_id, expires_at)
  VALUES (p_connection_id, p_user_id, 'instagram', p_ciphertext, p_connection_id::text,
          p_business_id, p_meta_user_id, p_expires_at);

  INSERT INTO public.social_accounts
    (user_id, platform, provider_account_id, username, connection_id, status)
  SELECT p_user_id, 'instagram', a->>'id', a->>'username', p_connection_id, 'connected'
  FROM jsonb_array_elements(p_accounts) a
  ON CONFLICT (user_id, platform, provider_account_id)
  DO UPDATE SET username = EXCLUDED.username, connection_id = EXCLUDED.connection_id,
                status = 'connected', connected_at = now();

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
REVOKE ALL ON FUNCTION public.store_instagram_connection(uuid,uuid,text,text,timestamptz,jsonb,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.store_instagram_connection(uuid,uuid,text,text,timestamptz,jsonb,text) TO service_role;
