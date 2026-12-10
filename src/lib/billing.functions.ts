import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const beginCaktoCheckout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const checkoutUrl = process.env["CAKTO_CHECKOUT_URL"];
    const productId = process.env["CAKTO_PRODUCT_ID"];
    if (!checkoutUrl || !productId) {
      return { url: null, error: "A contratação ainda aguarda a configuração do checkout da Cakto." };
    }

    let checkout: URL;
    try {
      checkout = new URL(checkoutUrl);
    } catch {
      return { url: null, error: "O endereço do checkout da Cakto está inválido." };
    }
    if (checkout.protocol !== "https:" || checkout.hostname !== "pay.cakto.com.br") {
      return { url: null, error: "Configure um link seguro de checkout da Cakto." };
    }

    const token = crypto.randomUUID();
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("cakto_checkout_sessions" as any).insert({
      id: token,
      user_id: context.userId,
      status: "pending",
      expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
    });
    if (error) {
      console.error("cakto_checkout_session_create_failed", { code: error.code });
      return { url: null, error: "Não foi possível iniciar a contratação. Tente novamente." };
    }

    checkout.searchParams.set("callback", token);
    return { url: checkout.toString(), error: null };
  });


export const cancelCaktoSubscription = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const clientId = process.env["CAKTO_CLIENT_ID"];
    const clientSecret = process.env["CAKTO_CLIENT_SECRET"];
    if (!clientId || !clientSecret) {
      return { ok: false, error: "O gerenciamento de assinatura aguarda a configuração da API Cakto." };
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: profile, error: profileError } = await supabaseAdmin
      .from("profiles" as any).select("plan, cakto_subscription_id")
      .eq("id", context.userId).maybeSingle();
    if (profileError || profile?.plan !== "complete" || !profile.cakto_subscription_id) {
      return { ok: false, error: "Não encontramos uma assinatura ativa para cancelar." };
    }

    const credentials = new URLSearchParams({ client_id: clientId, client_secret: clientSecret });
    const tokenResponse = await fetch("https://api.cakto.com.br/public_api/token/", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: credentials,
      signal: AbortSignal.timeout(15000),
    });
    if (!tokenResponse.ok) {
      console.error("cakto_auth_failed", { status: tokenResponse.status });
      return { ok: false, error: "Não foi possível autenticar na Cakto. Confira as credenciais e permissões." };
    }
    const tokenPayload = await tokenResponse.json() as { access_token?: string };
    if (!tokenPayload.access_token) return { ok: false, error: "A Cakto não retornou um token de acesso válido." };

    const cancelResponse = await fetch(
      `https://api.cakto.com.br/public_api/subscriptions/${encodeURIComponent(profile.cakto_subscription_id)}/cancel/`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenPayload.access_token}` },
        signal: AbortSignal.timeout(15000),
      },
    );
    if (!cancelResponse.ok) {
      console.error("cakto_cancel_failed", { status: cancelResponse.status });
      return { ok: false, error: "A Cakto não conseguiu cancelar a assinatura. Tente novamente ou acesse o suporte." };
    }
    return { ok: true, error: null };
  });
