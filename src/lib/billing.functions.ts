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
