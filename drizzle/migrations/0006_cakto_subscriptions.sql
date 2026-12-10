-- AutoDark subscriptions, Cakto webhook mapping, and server-enforced Free/Complete limits.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS plan text NOT NULL DEFAULT 'free',
  ADD COLUMN IF NOT EXISTS subscription_status text NOT NULL DEFAULT 'free',
  ADD COLUMN IF NOT EXISTS cakto_subscription_id text,
  ADD COLUMN IF NOT EXISTS subscription_started_at timestamptz,
  ADD COLUMN IF NOT EXISTS subscription_ends_at timestamptz,
  ADD COLUMN IF NOT EXISTS subscription_updated_at timestamptz NOT NULL DEFAULT now();

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_plan_check CHECK (plan IN ('free', 'complete')),
  ADD CONSTRAINT profiles_subscription_status_check
    CHECK (subscription_status IN ('free','active','trialing','past_due','paused','canceled','refunded','chargedback'));

CREATE TABLE public.cakto_checkout_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','completed','expired')),
  order_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '1 hour'),
  completed_at timestamptz
);
CREATE INDEX cakto_checkout_sessions_user ON public.cakto_checkout_sessions(user_id, created_at DESC);
ALTER TABLE public.cakto_checkout_sessions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.cakto_checkout_sessions FROM anon, authenticated;
GRANT ALL ON public.cakto_checkout_sessions TO service_role;

CREATE TABLE public.cakto_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  provider_subscription_id text NOT NULL UNIQUE,
  provider_product_id text NOT NULL,
  status text NOT NULL DEFAULT 'active',
  current_period_end timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX cakto_subscriptions_user ON public.cakto_subscriptions(user_id);
ALTER TABLE public.cakto_subscriptions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.cakto_subscriptions FROM anon, authenticated;
GRANT ALL ON public.cakto_subscriptions TO service_role;

CREATE TABLE public.cakto_webhook_events (
  event_key text PRIMARY KEY,
  event_name text NOT NULL,
  order_id text,
  received_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.cakto_webhook_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.cakto_webhook_events FROM anon, authenticated;
GRANT ALL ON public.cakto_webhook_events TO service_role;

-- Prevent a logged-in client from granting itself a paid plan by editing its profile.
CREATE OR REPLACE FUNCTION public.guard_profile_billing_fields()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF current_user IN ('authenticated','anon') AND (
    NEW.plan IS DISTINCT FROM OLD.plan OR
    NEW.subscription_status IS DISTINCT FROM OLD.subscription_status OR
    NEW.cakto_subscription_id IS DISTINCT FROM OLD.cakto_subscription_id OR
    NEW.subscription_started_at IS DISTINCT FROM OLD.subscription_started_at OR
    NEW.subscription_ends_at IS DISTINCT FROM OLD.subscription_ends_at OR
    NEW.subscription_updated_at IS DISTINCT FROM OLD.subscription_updated_at
  ) THEN
    RAISE EXCEPTION 'Os dados da assinatura só podem ser alterados pelo sistema.';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER guard_profile_billing_fields
BEFORE UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.guard_profile_billing_fields();

-- Enforce plan quotas in the database, including direct client-side Supabase writes.
CREATE OR REPLACE FUNCTION public.enforce_autodark_plan_limits()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_plan text := 'free';
  v_status text := 'free';
  v_count bigint := 0;
  v_limit integer;
  v_channel uuid;
  v_should_count boolean;
BEGIN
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
      IF TG_OP <> 'INSERT' THEN
        v_should_count := OLD.status IS DISTINCT FROM 'connected';
      END IF;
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
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER enforce_plan_social_accounts
BEFORE INSERT OR UPDATE OF status ON public.social_accounts
FOR EACH ROW EXECUTE FUNCTION public.enforce_autodark_plan_limits();
CREATE TRIGGER enforce_plan_videos
BEFORE INSERT OR UPDATE OF channel_id ON public.videos
FOR EACH ROW EXECUTE FUNCTION public.enforce_autodark_plan_limits();
CREATE TRIGGER enforce_plan_frames
BEFORE INSERT OR UPDATE OF channel_id ON public.frames
FOR EACH ROW EXECUTE FUNCTION public.enforce_autodark_plan_limits();
CREATE TRIGGER enforce_plan_weekly_slots
BEFORE INSERT OR UPDATE OF channel_id ON public.weekly_slots
FOR EACH ROW EXECUTE FUNCTION public.enforce_autodark_plan_limits();
