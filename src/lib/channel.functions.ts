import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const pauseSchema = z.object({ channelId: z.string().uuid(), paused: z.boolean() });
const disconnectSchema = z.object({ accountId: z.string().uuid() });

export const setInstagramChannelPaused = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(pauseSchema)
  .handler(async ({ context, data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: account, error } = await supabaseAdmin.from("social_accounts" as any)
      .update({ paused: data.paused })
      .eq("id", data.channelId).eq("user_id", context.userId).eq("platform", "instagram")
      .select("id").maybeSingle();
    if (error || !account) throw new Error("Não foi possível atualizar este canal.");
    return { ok: true };
  });

export const disconnectInstagramAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(disconnectSchema)
  .handler(async ({ context, data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: account, error: lookupError } = await supabaseAdmin.from("social_accounts" as any)
      .select("id, connection_id").eq("id", data.accountId)
      .eq("user_id", context.userId).eq("platform", "instagram").maybeSingle();
    if (lookupError || !account) throw new Error("Conta não encontrada.");
    const { error } = await supabaseAdmin.from("social_accounts" as any)
      .update({ status: "revoked", connection_id: null, paused: true })
      .eq("id", data.accountId).eq("user_id", context.userId);
    if (error) throw new Error("Não foi possível desconectar esta conta.");
    if (account.connection_id) {
      const { data: remaining } = await supabaseAdmin.from("social_accounts" as any)
        .select("id").eq("connection_id", account.connection_id).limit(1);
      if (!remaining?.length) {
        await supabaseAdmin.from("social_connections" as any).delete()
          .eq("id", account.connection_id).eq("user_id", context.userId);
      }
    }
    return { ok: true };
  });
