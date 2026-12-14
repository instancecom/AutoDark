import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const duplicateInstagramPublication = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({
    publicationId: z.string().uuid(),
    scheduledAt: z.string().datetime(),
  }))
  .handler(async ({ context, data }) => {
    const scheduledAt = new Date(data.scheduledAt);
    if (!Number.isFinite(scheduledAt.getTime()) || scheduledAt.getTime() <= Date.now()) {
      return { ok: false, error: "Escolha uma data futura." };
    }

    const { data: original, error: readError } = await context.supabase
      .from("publications" as any)
      .select("id,video_id,channel_id,platform,metadata")
      .eq("id", data.publicationId)
      .eq("user_id", context.userId)
      .maybeSingle();

    if (readError || !original) return { ok: false, error: "Publicação original não encontrada." };
    if (original.platform !== "instagram") return { ok: false, error: "Só é possível duplicar publicações do Instagram." };

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error: insertError } = await supabaseAdmin.from("publications" as any).insert({
      user_id: context.userId,
      video_id: original.video_id,
      channel_id: original.channel_id,
      platform: original.platform,
      metadata: original.metadata ?? {},
      scheduled_at: scheduledAt.toISOString(),
      status: "waiting",
    });

    if (insertError) {
      console.error("duplicate_instagram_publication_failed", { userId: context.userId, code: insertError.code });
      return { ok: false, error: "Não foi possível duplicar. Confira se já existe um agendamento neste horário." };
    }
    return { ok: true, error: null };
  });


export const rescheduleInstagramPublication = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({
    publicationId: z.string().uuid(),
    scheduledAt: z.string().datetime(),
  }))
  .handler(async ({ context, data }) => {
    const scheduledAt = new Date(data.scheduledAt);
    if (!Number.isFinite(scheduledAt.getTime()) || scheduledAt.getTime() <= Date.now()) {
      return { ok: false, error: "Escolha uma data futura." };
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: publication, error: readError } = await context.supabase
      .from("publications" as any)
      .select("id,status,platform")
      .eq("id", data.publicationId)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (readError || !publication) return { ok: false, error: "Agendamento não encontrado." };
    if (publication.platform !== "instagram" || !["waiting", "queued", "scheduled", "pending"].includes(publication.status)) {
      return { ok: false, error: "Somente agendamentos pendentes do Instagram podem ser movidos." };
    }
    const { error } = await supabaseAdmin.from("publications" as any)
      .update({ scheduled_at: scheduledAt.toISOString() })
      .eq("id", data.publicationId)
      .eq("user_id", context.userId);
    if (error) return { ok: false, error: "Não foi possível atualizar o agendamento." };
    return { ok: true, error: null };
  });
