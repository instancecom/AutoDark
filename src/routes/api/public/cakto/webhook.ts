import { createFileRoute } from "@tanstack/react-router";
import { sendTransactionalEmail } from "@/lib/transactional-email.server";

type CaktoData = Record<string, any>;

function safeEqual(a: string, b: string) {
  const left = new TextEncoder().encode(a);
  const right = new TextEncoder().encode(b);
  if (left.length !== right.length) return false;
  let diff = 0;
  for (let i = 0; i < left.length; i++) diff |= left[i]! ^ right[i]!;
  return diff === 0;
}

async function validSignature(raw: string, timestamp: string, signature: string, secret: string) {
  const sentAt = Number(timestamp);
  if (!Number.isFinite(sentAt) || Math.abs(Date.now() / 1000 - sentAt) > 300) return false;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const digest = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(`${timestamp}.${raw}`),
  );
  const hex = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  return safeEqual(signature, `v1=${hex}`);
}

function subscriptionId(data: CaktoData) {
  const id = data.subscription?.id ?? data.subscription_id;
  return id === undefined || id === null ? null : String(id);
}


async function sendSubscriptionNotice(db: any, userId: string, kind: import("@/emails/transactional-email").TransactionalEmailKind, eventKey: string) {
  const { data: authResult, error } = await db.auth.admin.getUserById(userId);
  if (error) throw new Error("Não foi possível localizar o destinatário do e-mail transacional.");
  if (!authResult?.user?.email) throw new Error("O usuário não possui e-mail cadastrado para receber a notificação.");
  const user = authResult.user;
  await sendTransactionalEmail({
    to: user.email,
    name: String(user.user_metadata?.name ?? user.user_metadata?.full_name ?? ""),
    kind,
    idempotencyKey: `autodark-${eventKey}`,
  });
}

async function processEvent(db: any, event: string, data: CaktoData, expectedProductId: string) {
  const productId = data.product?.id === undefined ? "" : String(data.product.id);
  const orderId = data.id === undefined ? null : String(data.id);
  const callback = typeof data.callback === "string" ? data.callback : "";
  const providerSubscriptionId = subscriptionId(data);
  const eventKey = `${event}:${orderId ?? providerSubscriptionId ?? (callback || "unknown")}`;

  const { data: processed, error: lookupError } = await db.from("cakto_webhook_events")
    .select("event_key").eq("event_key", eventKey).maybeSingle();
  if (lookupError) throw new Error("Não foi possível verificar o evento recebido.");
  if (processed) return;

  let userId: string | null = null;
  if (callback && /^[0-9a-f-]{36}$/i.test(callback)) {
    const { data: session } = await db.from("cakto_checkout_sessions")
      .select("id, user_id, status, expires_at").eq("id", callback).maybeSingle();
    if (session && (session.status === "completed" || (session.status === "pending" && new Date(session.expires_at).getTime() > Date.now()))) {
      userId = session.user_id;
    }
  }
  if (!userId && providerSubscriptionId) {
    const { data: existing } = await db.from("cakto_subscriptions")
      .select("user_id").eq("provider_subscription_id", providerSubscriptionId).maybeSingle();
    userId = existing?.user_id ?? null;
  }

  if (event === "purchase_approved") {
    if (productId !== expectedProductId || data.status !== "paid" || !userId) return;
    if (providerSubscriptionId) {
      const { error: subscriptionError } = await db.from("cakto_subscriptions").upsert({
        user_id: userId,
        provider_subscription_id: providerSubscriptionId,
        provider_product_id: expectedProductId,
        status: "active",
        updated_at: new Date().toISOString(),
      }, { onConflict: "provider_subscription_id" });
      if (subscriptionError) throw new Error("Não foi possível registrar a assinatura.");
    }
    const { error: profileError } = await db.from("profiles").update({
      plan: "complete",
      subscription_status: "active",
      cakto_subscription_id: providerSubscriptionId,
      subscription_started_at: data.paidAt ?? new Date().toISOString(),
      subscription_ends_at: null,
      subscription_updated_at: new Date().toISOString(),
    }).eq("id", userId);
    if (profileError) throw new Error("Não foi possível liberar o plano após a confirmação.");
    if (callback) {
      const { error: sessionError } = await db.from("cakto_checkout_sessions").update({
        status: "completed", order_id: orderId, completed_at: new Date().toISOString(),
      }).eq("id", callback);
      if (sessionError) throw new Error("Não foi possível concluir a sessão de checkout.");
    }
    await sendSubscriptionNotice(db, userId, "subscription_activated", eventKey);
    const { error: saveEventError } = await db.from("cakto_webhook_events").insert({
      event_key: eventKey, event_name: event, order_id: orderId,
    });
    if (saveEventError && saveEventError.code !== "23505") throw new Error("Não foi possível registrar o evento processado.");
    return;
  }

  if (!userId) return;
  const activeEvents = new Set(["subscription_renewed", "subscription_resumed", "subscription_late_recovered"]);
  const inactiveEvents: Record<string, string> = {
    subscription_canceled: "canceled",
    subscription_paused: "paused",
    subscription_late: "past_due",
    subscription_renewal_refused: "past_due",
    refund: "refunded",
    chargeback: "chargedback",
  };
  if (activeEvents.has(event)) {
    if (providerSubscriptionId) {
      const { error: subscriptionError } = await db.from("cakto_subscriptions").update({ status: "active", updated_at: new Date().toISOString() })
        .eq("provider_subscription_id", providerSubscriptionId);
      if (subscriptionError) throw new Error("Não foi possível atualizar a assinatura.");
    }
    const { error: profileError } = await db.from("profiles").update({
      plan: "complete", subscription_status: "active",
      subscription_updated_at: new Date().toISOString(),
    }).eq("id", userId);
    if (profileError) throw new Error("Não foi possível liberar o plano renovado.");
  } else if (inactiveEvents[event]) {
    const status = inactiveEvents[event]!;
    if (providerSubscriptionId) {
      const { error: subscriptionError } = await db.from("cakto_subscriptions").update({ status, updated_at: new Date().toISOString() })
        .eq("provider_subscription_id", providerSubscriptionId);
      if (subscriptionError) throw new Error("Não foi possível atualizar a assinatura.");
    }
    const { error: profileError } = await db.from("profiles").update({
      plan: "free", subscription_status: status,
      subscription_updated_at: new Date().toISOString(),
    }).eq("id", userId);
    if (profileError) throw new Error("Não foi possível atualizar o acesso do usuário.");
  }
  const emailKind: Record<string, import("@/emails/transactional-email").TransactionalEmailKind> = {
    subscription_renewed: "subscription_renewed",
    subscription_resumed: "subscription_resumed",
    subscription_late_recovered: "subscription_resumed",
    subscription_canceled: "subscription_canceled",
    subscription_paused: "subscription_paused",
    subscription_late: "payment_late",
    subscription_renewal_refused: "payment_failed",
    refund: "refund",
    chargeback: "chargeback",
  };
  if (emailKind[event]) await sendSubscriptionNotice(db, userId, emailKind[event]!, eventKey);

  const { error: saveEventError } = await db.from("cakto_webhook_events").insert({
    event_key: eventKey, event_name: event, order_id: orderId,
  });
  if (saveEventError && saveEventError.code !== "23505") throw new Error("Não foi possível registrar o evento processado.");
}

export const Route = createFileRoute("/api/public/cakto/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const secret = process.env["CAKTO_WEBHOOK_SECRET"];
        const productId = process.env["CAKTO_PRODUCT_ID"];
        if (!secret || !productId) return Response.json({ error: "Webhook não configurado." }, { status: 503 });

        const raw = await request.text();
        const timestamp = request.headers.get("x-cakto-timestamp") ?? "";
        const signature = request.headers.get("x-cakto-signature") ?? "";
        if (!await validSignature(raw, timestamp, signature, secret)) {
          return Response.json({ error: "Assinatura inválida." }, { status: 401 });
        }

        let payload: { secret?: string; event?: string; data?: CaktoData | CaktoData[] };
        try {
          payload = JSON.parse(raw);
        } catch {
          return Response.json({ error: "Payload inválido." }, { status: 400 });
        }
        if (typeof payload.secret !== "string" || !safeEqual(payload.secret, secret) || typeof payload.event !== "string") {
          return Response.json({ error: "Webhook não autorizado." }, { status: 401 });
        }

        const items = Array.isArray(payload.data) ? payload.data : [payload.data];
        try {
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          for (const item of items) {
            if (item && typeof item === "object") {
              await processEvent(supabaseAdmin, payload.event, item, productId);
            }
          }
          return Response.json({ ok: true });
        } catch (error) {
          console.error("cakto_webhook_processing_failed", {
            message: error instanceof Error ? error.message : "unknown",
          });
          return Response.json({ error: "Falha ao processar o evento." }, { status: 500 });
        }
      },
    },
  },
});
