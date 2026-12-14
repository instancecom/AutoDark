-- Media organization and a narrowly scoped owner dashboard.
ALTER TABLE public.videos ADD COLUMN IF NOT EXISTS folder text NOT NULL DEFAULT 'Sem pasta', ADD COLUMN IF NOT EXISTS tags text[] NOT NULL DEFAULT '{}';
ALTER TABLE public.frames ADD COLUMN IF NOT EXISTS folder text NOT NULL DEFAULT 'Sem pasta', ADD COLUMN IF NOT EXISTS tags text[] NOT NULL DEFAULT '{}';
CREATE INDEX IF NOT EXISTS videos_user_folder_idx ON public.videos(user_id, channel_id, folder);
CREATE INDEX IF NOT EXISTS frames_user_folder_idx ON public.frames(user_id, channel_id, folder);

CREATE OR REPLACE FUNCTION public.get_autodark_admin_overview()
RETURNS TABLE(total_users bigint, free_users bigint, paid_users bigint, connected_instagram bigint, instagram_publications bigint, telegram_destinations bigint, telegram_queued bigint, telegram_sent bigint)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
 IF NOT public.is_autodark_admin() THEN RAISE EXCEPTION 'Acesso restrito ao administrador AutoDark.'; END IF;
 RETURN QUERY SELECT
  (SELECT count(*) FROM public.profiles)::bigint,
  (SELECT count(*) FROM public.profiles p WHERE p.plan='free' OR p.subscription_status NOT IN ('active','trialing'))::bigint,
  (SELECT count(*) FROM public.profiles p WHERE p.plan='complete' AND p.subscription_status IN ('active','trialing'))::bigint,
  (SELECT count(*) FROM public.social_accounts a WHERE a.platform='instagram' AND a.status='connected')::bigint,
  (SELECT count(*) FROM public.publications)::bigint,
  (SELECT count(*) FROM public.telegram_destinations)::bigint,
  (SELECT count(*) FROM public.telegram_publications p WHERE p.status IN ('queued','processing'))::bigint,
  (SELECT count(*) FROM public.telegram_publications p WHERE p.status='published')::bigint;
END; $$;
REVOKE ALL ON FUNCTION public.get_autodark_admin_overview() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_autodark_admin_overview() TO authenticated;
