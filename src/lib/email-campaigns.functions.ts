import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { apiUsageLimitMessage, releaseApiUsage, reserveApiUsage, settleApiUsage } from "@/lib/api-usage.server";

const campaignInput = z.object({ campaignId: z.string().uuid() });
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (char) => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[char] ?? char));

export const getEmailCampaignConfig = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => ({
    ready: Boolean(process.env["RESEND_API_KEY"] && process.env["EMAIL_FROM"] && process.env["EMAIL_APP_URL"]),
    provider: "Resend",
    missing: [
      ...(!process.env["RESEND_API_KEY"] ? ["RESEND_API_KEY"] : []),
      ...(!process.env["EMAIL_FROM"] ? ["EMAIL_FROM"] : []),
      ...(!process.env["EMAIL_APP_URL"] ? ["EMAIL_APP_URL"] : []),
    ],
  }));

export const sendEmailCampaign = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(campaignInput)
  .handler(async ({ context, data }) => {
    const apiKey = process.env["RESEND_API_KEY"];
    const from = process.env["EMAIL_FROM"];
    const appUrlValue = process.env["EMAIL_APP_URL"];
    if (!apiKey || !from || !appUrlValue) {
      return { ok: false, error: "Configure RESEND_API_KEY, EMAIL_FROM e EMAIL_APP_URL antes de enviar." };
    }
    let appUrl: URL;
    try {
      appUrl = new URL(appUrlValue);
      if (appUrl.protocol !== "https:") throw new Error("HTTPS obrigatório");
    } catch {
      return { ok: false, error: "EMAIL_APP_URL precisa ser uma URL HTTPS válida." };
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: campaign, error: campaignError } = await supabaseAdmin
      .from("email_campaigns" as any).select("id,user_id,list_id,name,subject,preview_text,body_text,status,scheduled_at")
      .eq("id", data.campaignId).eq("user_id", context.userId).maybeSingle();
    if (campaignError || !campaign) return { ok: false, error: "Campanha não encontrada." };
    if (!campaign.list_id || !campaign.subject?.trim() || !campaign.body_text?.trim()) {
      return { ok: false, error: "A campanha precisa ter lista, assunto e mensagem." };
    }
    if (!["draft", "ready"].includes(campaign.status)) {
      return { ok: false, error: "Esta campanha já foi iniciada ou enviada." };
    }

    const { data: members, error: membersError } = await supabaseAdmin
      .from("email_list_contacts" as any).select("contact_id")
      .eq("user_id", context.userId).eq("list_id", campaign.list_id);
    if (membersError) return { ok: false, error: "Não foi possível carregar a lista de destinatários." };
    const contactIds = (members ?? []).map((row: { contact_id: string }) => row.contact_id);
    if (!contactIds.length) return { ok: false, error: "Esta lista ainda não possui contatos." };

    const { data: contacts, error: contactsError } = await supabaseAdmin
      .from("email_contacts" as any).select("id,email,first_name")
      .eq("user_id", context.userId).eq("consent_status", "subscribed").in("id", contactIds);
    if (contactsError) return { ok: false, error: "Não foi possível validar os contatos inscritos." };
    const recipients = contacts ?? [];
    if (!recipients.length) return { ok: false, error: "Não há contatos com consentimento ativo nesta lista." };
    if (recipients.length > 500) return { ok: false, error: "Esta versão permite até 500 destinatários por campanha. Divida a audiência em listas menores." };

    const { data: locked, error: lockError } = await supabaseAdmin.from("email_campaigns" as any)
      .update({ status: "sending", recipient_count: recipients.length, accepted_count: 0 })
      .eq("id", campaign.id).eq("user_id", context.userId).in("status", ["draft", "ready"]).select("id").maybeSingle();
    if (lockError || !locked) return { ok: false, error: "Esta campanha já foi iniciada. Atualize a página antes de tentar novamente." };

    let usageReservation;
    try {
      usageReservation = await reserveApiUsage({ userId: context.userId, provider: "resend", feature: "email_marketing", quantity: recipients.length, unit: "recipients", idempotencyKey: `email-campaign:${campaign.id}` });
    } catch {
      await supabaseAdmin.from("email_campaigns" as any).update({ status: campaign.status }).eq("id", campaign.id).eq("user_id", context.userId);
      return { ok: false, error: "Não foi possível validar o limite mensal de e-mail marketing. Nenhum envio foi iniciado." };
    }
    if (!usageReservation.allowed) {
      await supabaseAdmin.from("email_campaigns" as any).update({ status: campaign.status }).eq("id", campaign.id).eq("user_id", context.userId);
      return { ok: false, error: apiUsageLimitMessage(usageReservation) };
    }

    const tokens = recipients.map((contact: { id: string }) => ({
      token: crypto.randomUUID(), user_id: context.userId, contact_id: contact.id,
    }));
    const { error: tokenError } = await supabaseAdmin.from("email_unsubscribe_tokens" as any).insert(tokens);
    if (tokenError) {
      await releaseApiUsage(usageReservation.reservation_id);
      await supabaseAdmin.from("email_campaigns" as any).update({ status: "failed" }).eq("id", campaign.id);
      return { ok: false, error: "Não foi possível preparar os links de descadastro. Nenhum e-mail foi enviado." };
    }

    const tokenByContact = new Map(tokens.map((item) => [item.contact_id, item.token]));
    const bodyText = String(campaign.body_text);
    const htmlBody = escapeHtml(bodyText).replace(/\r?\n/g, "<br>");
    let accepted = 0;
    try {
      const isScheduled = Boolean(campaign.scheduled_at && new Date(campaign.scheduled_at).getTime() > Date.now());
      if (isScheduled && recipients.length > 100) throw new Error("Agendamentos permitem até 100 destinatários por campanha. Divida a lista em campanhas menores.");
      const chunkSize = isScheduled ? 1 : 100;
      for (let offset = 0; offset < recipients.length; offset += chunkSize) {
        const batch = recipients.slice(offset, offset + chunkSize).map((contact: { id: string; email: string; first_name?: string }) => {
          const unsubscribeUrl = new URL("/email-unsubscribe", appUrl);
          unsubscribeUrl.searchParams.set("token", tokenByContact.get(contact.id)!);
          const greeting = contact.first_name ? `<p>Olá, ${escapeHtml(contact.first_name)}!</p>` : "";
          return {
            from,
            to: [contact.email],
            subject: campaign.subject,
            html: `${greeting}<div>${htmlBody}</div><hr><p style="font-size:12px;color:#666">Você está recebendo esta mensagem porque se inscreveu para receber comunicações. <a href="${unsubscribeUrl.toString()}">Cancelar inscrição</a>.</p>`,
            text: `${contact.first_name ? `Olá, ${contact.first_name}!\\n\\n` : ""}${bodyText}\\n\\nCancelar inscrição: ${unsubscribeUrl.toString()}`,
            ...(isScheduled ? { scheduled_at: campaign.scheduled_at } : {}),
            headers: { "List-Unsubscribe": `<${unsubscribeUrl.toString()}>` },
          };
        });
        const response = await fetch(isScheduled ? "https://api.resend.com/emails" : "https://api.resend.com/emails/batch", {
          method: "POST",
          headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", "Idempotency-Key": `autodark-${campaign.id}-${offset}` },
          body: JSON.stringify(isScheduled ? batch[0] : batch),
          signal: AbortSignal.timeout(30000),
        });
        if (!response.ok) {
          console.error("email_campaign_provider_error", { status: response.status });
          throw new Error(response.status === 401 || response.status === 403 ? "A chave do Resend foi recusada." : "O provedor recusou o envio. Confira o domínio remetente e tente novamente.");
        }
        // A 2xx response means the provider accepted this batch, even if tracking data is incomplete.
        accepted += batch.length;
        const providerResult = await response.json().catch(() => ({})) as { id?: string; data?: Array<{ id?: string }> };
        const providerIds = isScheduled ? (providerResult.id ? [{ id: providerResult.id }] : []) : (providerResult.data ?? []);
        if (providerIds.length !== batch.length || providerIds.some(item => !item.id)) {
          throw new Error("O provedor aceitou a solicitação, mas não retornou todos os identificadores. Confira o Resend antes de reenviar.");
        }
        const recipientRows = recipients.slice(offset, offset + chunkSize).map((contact: { id: string }, index: number) => ({
          user_id: context.userId, campaign_id: campaign.id, contact_id: contact.id,
          provider_email_id: providerIds[index]!.id!, status: "accepted",
        }));
        const { error: recipientSaveError } = await supabaseAdmin.from("email_campaign_recipients" as any).upsert(recipientRows, { onConflict: "provider_email_id" });
        if (recipientSaveError) throw new Error("Os e-mails foram aceitos, mas não foi possível registrar o rastreamento. Não reenvie esta campanha.");
        await supabaseAdmin.from("email_campaigns" as any).update({ accepted_count: accepted }).eq("id", campaign.id).eq("user_id", context.userId);
      }
      const { error: finishError } = await supabaseAdmin.from("email_campaigns" as any).update({
        status: campaign.scheduled_at && new Date(campaign.scheduled_at).getTime() > Date.now() ? "scheduled" : "sent", sent_at: campaign.scheduled_at && new Date(campaign.scheduled_at).getTime() > Date.now() ? null : new Date().toISOString(), recipient_count: accepted,
      }).eq("id", campaign.id).eq("user_id", context.userId);
      if (finishError) throw new Error("Os e-mails foram aceitos pelo provedor, mas não foi possível atualizar o status da campanha. Não tente reenviar; atualize e confira o histórico.");
      await settleApiUsage(usageReservation.reservation_id, accepted);
      return { ok: true, accepted, error: null };
    } catch (error) {
      if (accepted > 0) await settleApiUsage(usageReservation.reservation_id, accepted);
      else await releaseApiUsage(usageReservation.reservation_id);
      await supabaseAdmin.from("email_campaigns" as any).update({ status: "failed", accepted_count: accepted }).eq("id", campaign.id).eq("user_id", context.userId);
      return { ok: false, error: error instanceof Error ? error.message : "Falha ao enviar a campanha." };
    }
  });

export const unsubscribeEmailContact = createServerFn({ method: "POST" })
  .inputValidator(z.object({ token: z.string().uuid() }))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: record, error } = await supabaseAdmin.from("email_unsubscribe_tokens" as any)
      .select("token,user_id,contact_id,expires_at").eq("token", data.token).maybeSingle();
    if (error || !record || new Date(record.expires_at).getTime() < Date.now()) return { ok: false, error: "Este link de descadastro é inválido, expirou ou já foi utilizado." };
    const { error: updateError } = await supabaseAdmin.from("email_contacts" as any)
      .update({ consent_status: "unsubscribed", updated_at: new Date().toISOString() })
      .eq("id", record.contact_id).eq("user_id", record.user_id);
    if (updateError) return { ok: false, error: "Não foi possível concluir o descadastro. Tente novamente." };
    await supabaseAdmin.from("email_unsubscribe_tokens" as any).delete().eq("contact_id", record.contact_id).eq("user_id", record.user_id);
    return { ok: true, error: null };
  });
