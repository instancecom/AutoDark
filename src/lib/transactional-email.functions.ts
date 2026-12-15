import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { sendTransactionalEmail } from "@/lib/transactional-email.server";

export const sendWelcomeEmailIfNeeded = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin.auth.admin.getUserById(context.userId);
    if (error || !data.user?.email) throw new Error("Não foi possível validar o usuário para o e-mail de boas-vindas.");

    const user = data.user;
    if (user.app_metadata?.autodark_welcome_email_sent_at) return { sent: false, reason: "already_sent" };

    await sendTransactionalEmail({
      to: user.email,
      name: String(user.user_metadata?.name ?? user.user_metadata?.full_name ?? ""),
      kind: "welcome",
      idempotencyKey: `autodark-welcome-${user.id}`,
    });

    const { error: updateError } = await supabaseAdmin.auth.admin.updateUserById(user.id, {
      app_metadata: {
        ...(user.app_metadata ?? {}),
        autodark_welcome_email_sent_at: new Date().toISOString(),
      },
    });
    if (updateError) throw new Error("E-mail enviado, mas não foi possível registrar o envio.");
    return { sent: true };
  });
