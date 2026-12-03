CREATE OR REPLACE FUNCTION public.store_instagram_connection(p_user_id uuid, p_ciphertext text, p_business_id text, p_expires_at timestamptz DEFAULT NULL, p_accounts jsonb DEFAULT '[]'::jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
IF jsonb_typeof(p_accounts) <> 'array' OR jsonb_array_length(p_accounts) = 0 THEN RAISE EXCEPTION 'No accounts'; END IF;
INSERT INTO public.social_tokens(user_id,platform,token_ciphertext,client_business_id,expires_at) VALUES (p_user_id,'instagram',p_ciphertext,p_business_id,p_expires_at) ON CONFLICT(user_id,platform) DO UPDATE SET token_ciphertext=EXCLUDED.token_ciphertext,client_business_id=EXCLUDED.client_business_id,expires_at=EXCLUDED.expires_at,updated_at=now();
DELETE FROM public.social_accounts WHERE user_id=p_user_id AND platform='instagram';
INSERT INTO public.social_accounts(user_id,platform,provider_account_id,username) SELECT p_user_id,'instagram',a->>'id',a->>'username' FROM jsonb_array_elements(p_accounts) a;
END;
$$;
REVOKE ALL ON FUNCTION public.store_instagram_connection(uuid,text,text,timestamptz,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.store_instagram_connection(uuid,text,text,timestamptz,jsonb) TO service_role;