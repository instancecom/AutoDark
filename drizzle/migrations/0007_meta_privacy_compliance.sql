-- Store the Meta Login user identifier to process Meta data deletion callbacks safely.
ALTER TABLE public.social_connections
  ADD COLUMN IF NOT EXISTS meta_user_id text;

CREATE INDEX IF NOT EXISTS social_connections_meta_user
  ON public.social_connections(meta_user_id)
  WHERE meta_user_id IS NOT NULL;
