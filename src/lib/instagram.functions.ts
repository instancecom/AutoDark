import { createServerFn } from "@tanstack/react-start";
import { getRequest, setResponseHeader } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { hashState, OAUTH_TTL_SECONDS, randomState, stateCookie } from "./instagram-oauth";

export const beginInstagram = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    setResponseHeader("Cache-Control", "no-store");
    const { metaConfig } = await import("./instagram.server");
    const config = metaConfig();
    if (!config) return { url: null, error: "A conexão Instagram aguarda a configuração do aplicativo Meta." };
    const origin = getRequest().headers.get("origin") ?? new URL(getRequest().url).origin;
    if (origin !== new URL(config.redirectUri).origin) {
      return { url: null, error: "Abra a AutoDark no endereço configurado para a conexão Instagram." };
    }
    const state = randomState();
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("oauth_states").delete().eq("user_id", context.userId)
      .eq("platform", "instagram").lt("expires_at", new Date().toISOString());
    const { error } = await supabaseAdmin.from("oauth_states").insert({
      state_hash: await hashState(state), user_id: context.userId, platform: "instagram",
      expires_at: new Date(Date.now() + OAUTH_TTL_SECONDS * 1000).toISOString(),
    });
    if (error) return { url: null, error: "Não foi possível iniciar a conexão. Tente novamente." };
    setResponseHeader("Set-Cookie", stateCookie(state));
    return { url: "/api/public/instagram/start", error: null };
  });