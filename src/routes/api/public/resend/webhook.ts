import { createFileRoute } from "@tanstack/react-router";

function safeEqual(a: string, b: string) {
  const left = new TextEncoder().encode(a);
  const right = new TextEncoder().encode(b);
  if (left.length !== right.length) return false;
  let diff = 0;
  for (let i = 0; i < left.length; i++) diff |= left[i]! ^ right[i]!;
  return diff === 0;
}

function decodeSecret(secret: string) {
  const value = secret.startsWith("whsec_") ? secret.slice(6) : secret;
  const binary = atob(value);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

async function verifyResendSignature(raw: string, headers: Headers, secret: string) {
  const id = headers.get("svix-id") ?? "";
  const timestamp = headers.get("svix-timestamp") ?? "";
  const signatures = headers.get("svix-signature") ?? "";
  const seconds = Number(timestamp);
  if (!id || !timestamp || !signatures || !Number.isFinite(seconds) || Math.abs(Date.now() / 1000 - seconds) > 300) return false;
  let keyBytes: Uint8Array;
  try { keyBytes = decodeSecret(secret); } catch { return false; }
  const key = await crypto.subtle.importKey("raw", keyBytes, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const digest = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${id}.${timestamp}.${raw}`));
  const expected = btoa(String.fromCharCode(...new Uint8Array(digest)));
  return signatures.split(" ").some((part) => {
    const [version, value] = part.split(",");
    return version === "v1" && typeof value === "string" && safeEqual(value, expected);
  });
}

export const Route = createFileRoute("/api/public/resend/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const secret = process.env["RESEND_WEBHOOK_SECRET"];
        if (!secret) return Response.json({ error: "Webhook do Resend não configurado." }, { status: 503 });
        const raw = await request.text();
        if (!await verifyResendSignature(raw, request.headers, secret)) {
          return Response.json({ error: "Assinatura inválida." }, { status: 401 });
        }
        let payload: { type?: string; created_at?: string; data?: { email_id?: string; id?: string } };
        try { payload = JSON.parse(raw); } catch { return Response.json({ error: "Payload inválido." }, { status: 400 }); }
        const eventType = payload.type ?? "";
        const emailId = payload.data?.email_id ?? payload.data?.id ?? "";
        const eventId = request.headers.get("svix-id") ?? "";
        if (!eventId || !emailId || !["email.sent", "email.delivered", "email.opened", "email.clicked", "email.bounced", "email.complained"].includes(eventType)) {
          return Response.json({ ok: true, ignored: true });
        }
        try {
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const statusByEvent: Record<string, string> = {
            "email.sent": "sent", "email.delivered": "delivered", "email.opened": "opened",
            "email.clicked": "clicked", "email.bounced": "bounced", "email.complained": "complained",
          };
          const status = statusByEvent[eventType]!;
          const timestamp = payload.created_at ?? new Date().toISOString();
          const timeField: Record<string, string> = {
            delivered: "delivered_at", opened: "opened_at", clicked: "clicked_at", bounced: "bounced_at",
          };
          const update: Record<string, unknown> = { status };
          if (timeField[status]) update[timeField[status]!] = timestamp;
          const { data: recipient, error: recipientError } = await supabaseAdmin
            .from("email_campaign_recipients" as any).select("campaign_id,user_id,status")
            .eq("provider_email_id", emailId).maybeSingle();
          if (recipientError) throw recipientError;
          if (!recipient) return Response.json({ error: "Mensagem ainda não vinculada à campanha; o provedor pode repetir o webhook." }, { status: 503 });
          const { error: eventError } = await supabaseAdmin.from("email_provider_events" as any).insert({
            provider_event_id: eventId, provider_email_id: emailId, event_type: eventType,
            occurred_at: payload.created_at ?? new Date().toISOString(),
          });
          if (eventError?.code === "23505") return Response.json({ ok: true, duplicate: true });
          if (eventError) throw eventError;

          if (recipient) {
            const rank: Record<string, number> = { accepted: 0, sent: 1, delivered: 2, opened: 3, clicked: 4, bounced: 5, complained: 6 };
            if ((rank[status] ?? 0) >= (rank[recipient.status] ?? 0)) {
              const { error: updateError } = await supabaseAdmin.from("email_campaign_recipients" as any)
                .update(update).eq("provider_email_id", emailId);
              if (updateError) throw updateError;
            }
            const { data: rows, error: rowsError } = await supabaseAdmin
              .from("email_campaign_recipients" as any).select("status")
              .eq("campaign_id", recipient.campaign_id).eq("user_id", recipient.user_id);
            if (rowsError) throw rowsError;
            const statuses = rows ?? [];
            if (statuses.length > 0 && statuses.every((row: { status: string }) => row.status !== "accepted")) {
              const { error: sentError } = await supabaseAdmin.from("email_campaigns" as any)
                .update({ status: "sent", sent_at: timestamp }).eq("id", recipient.campaign_id).eq("user_id", recipient.user_id);
              if (sentError) throw sentError;
            }
            const delivered = statuses.filter((row: { status: string }) => ["delivered", "opened", "clicked"].includes(row.status)).length;
            const opened = statuses.filter((row: { status: string }) => ["opened", "clicked"].includes(row.status)).length;
            const clicked = statuses.filter((row: { status: string }) => row.status === "clicked").length;
            const bounced = statuses.filter((row: { status: string }) => row.status === "bounced").length;
            const { error: campaignError } = await supabaseAdmin.from("email_campaigns" as any).update({
              delivered_count: delivered, opened_count: opened, clicked_count: clicked, bounced_count: bounced,
            }).eq("id", recipient.campaign_id).eq("user_id", recipient.user_id);
            if (campaignError) throw campaignError;
          }
          return Response.json({ ok: true });
        } catch (error) {
          console.error("resend_webhook_processing_failed", error);
          return Response.json({ error: "Falha ao processar evento." }, { status: 500 });
        }
      },
    },
  },
});
