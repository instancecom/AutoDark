-- Centralized AutoDark access policy and permanent administrator bypass.
-- The admin identity is tied to a verified Supabase Auth email, not client-editable profile data.
CREATE OR REPLACE FUNCTION public.is_autodark_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM auth.users u
    WHERE u.id = auth.uid()
      AND lower(coalesce(u.email, '')) = 'instance.com@gmail.com'
  );
$$;
REVOKE ALL ON FUNCTION public.is_autodark_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_autodark_admin() TO authenticated, service_role;

-- Keep the original server-side quota checks and add the permanent admin bypass
-- plus Free/Complete quotas for Telegram.
CREATE OR REPLACE FUNCTION public.enforce_autodark_plan_limits()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_plan text := 'free';
  v_status text := 'free';
  v_count bigint := 0;
  v_limit integer;
  v_channel uuid;
  v_should_count boolean;
  v_is_admin boolean := false;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM auth.users u
    WHERE u.id = NEW.user_id
      AND lower(coalesce(u.email, '')) = 'instance.com@gmail.com'
  ) INTO v_is_admin;
  IF v_is_admin THEN RETURN NEW; END IF;

  SELECT p.plan, p.subscription_status INTO v_plan, v_status
  FROM public.profiles p WHERE p.id = NEW.user_id;
  v_plan := coalesce(v_plan, 'free');
  v_status := coalesce(v_status, 'free');
  IF v_plan <> 'complete' OR v_status NOT IN ('active','trialing') THEN
    v_plan := 'free';
  END IF;

  IF TG_TABLE_NAME = 'social_accounts' THEN
    IF NEW.platform = 'instagram' AND NEW.status = 'connected' THEN
      v_should_count := true;
      IF TG_OP <> 'INSERT' THEN v_should_count := OLD.status IS DISTINCT FROM 'connected'; END IF;
      IF v_should_count THEN
        SELECT count(*) INTO v_count FROM public.social_accounts
        WHERE user_id = NEW.user_id AND platform = 'instagram' AND status = 'connected'
          AND (TG_OP = 'INSERT' OR id <> NEW.id);
        v_limit := CASE WHEN v_plan = 'complete' THEN 5 ELSE 1 END;
        IF v_count >= v_limit THEN RAISE EXCEPTION 'Limite do plano atingido: até % canal(is) Instagram.', v_limit; END IF;
      END IF;
    END IF;
  ELSIF TG_TABLE_NAME = 'videos' THEN
    v_channel := NEW.channel_id;
    SELECT count(*) INTO v_count FROM public.videos
      WHERE user_id = NEW.user_id AND channel_id IS NOT DISTINCT FROM v_channel
        AND (TG_OP = 'INSERT' OR id <> NEW.id);
    v_limit := CASE WHEN v_plan = 'complete' THEN 500 ELSE 20 END;
    IF v_count >= v_limit THEN RAISE EXCEPTION 'Limite do plano atingido: até % vídeos por canal.', v_limit; END IF;
  ELSIF TG_TABLE_NAME = 'frames' THEN
    SELECT count(*) INTO v_count FROM public.frames
      WHERE user_id = NEW.user_id AND channel_id IS NOT DISTINCT FROM NEW.channel_id
        AND (TG_OP = 'INSERT' OR id <> NEW.id);
    v_limit := CASE WHEN v_plan = 'complete' THEN 2147483647 ELSE 1 END;
    IF v_count >= v_limit THEN RAISE EXCEPTION 'O plano Free permite apenas 1 modelo visual por canal. Faça upgrade para o Completo.'; END IF;
  ELSIF TG_TABLE_NAME = 'weekly_slots' THEN
    SELECT count(*) INTO v_count FROM public.weekly_slots
      WHERE user_id = NEW.user_id AND channel_id IS NOT DISTINCT FROM NEW.channel_id
        AND (TG_OP = 'INSERT' OR id <> NEW.id);
    v_limit := CASE WHEN v_plan = 'complete' THEN 2147483647 ELSE 3 END;
    IF v_count >= v_limit THEN RAISE EXCEPTION 'O plano Free permite até 3 horários por canal. Faça upgrade para o Completo.'; END IF;
  ELSIF TG_TABLE_NAME = 'telegram_destinations' THEN
    SELECT count(*) INTO v_count FROM public.telegram_destinations
      WHERE user_id = NEW.user_id AND (TG_OP = 'INSERT' OR id <> NEW.id);
    v_limit := CASE WHEN v_plan = 'complete' THEN 2147483647 ELSE 1 END;
    IF v_count >= v_limit THEN RAISE EXCEPTION 'O plano Free permite cadastrar 1 destino Telegram. Faça upgrade para o Completo.'; END IF;
  ELSIF TG_TABLE_NAME = 'telegram_publications' THEN
    SELECT count(*) INTO v_count FROM public.telegram_publications
      WHERE user_id = NEW.user_id AND status IN ('queued','processing');
    v_limit := CASE WHEN v_plan = 'complete' THEN 2147483647 ELSE 10 END;
    IF v_count >= v_limit THEN RAISE EXCEPTION 'O plano Free permite até 10 publicações Telegram pendentes. Faça upgrade para o Completo.'; END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS enforce_plan_telegram_destinations ON public.telegram_destinations;
CREATE TRIGGER enforce_plan_telegram_destinations
BEFORE INSERT ON public.telegram_destinations
FOR EACH ROW EXECUTE FUNCTION public.enforce_autodark_plan_limits();

DROP TRIGGER IF EXISTS enforce_plan_telegram_publications ON public.telegram_publications;
CREATE TRIGGER enforce_plan_telegram_publications
BEFORE INSERT ON public.telegram_publications
FOR EACH ROW EXECUTE FUNCTION public.enforce_autodark_plan_limits();

COMMENT ON FUNCTION public.is_autodark_admin() IS
'True only for the verified AutoDark owner account instance.com@gmail.com. Use this helper in future RLS policies and feature gates to preserve permanent admin access.';
