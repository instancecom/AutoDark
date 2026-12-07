import { GRAPH_BASE, decryptToken } from "./instagram-oauth";
import { dueOccurrences, instagramCaption } from "./publishing";
import { readCaption } from "./captions";

const WINDOW_MINUTES = 20;
const BUCKET = "autodark-media";

async function graph(path: string, token: string, init: { method?: string; params?: Record<string, string> } = {}) {
  const url = new URL(`${GRAPH_BASE}/${path}`);
  const body = new URLSearchParams(init.params ?? {});
  const method = init.method ?? "GET";
  if (method === "GET") url.search = body.toString();
  const response = await fetch(url, {
    method,
    headers: { Authorization: `Bearer ${token}`, ...(method === "GET" ? {} : { "Content-Type": "application/x-www-form-urlencoded" }) },
    ...(method === "GET" ? {} : { body }),
    signal: AbortSignal.timeout(15000),
  });
  const json = (await response.json().catch(() => ({}))) as Record<string, unknown> & { error?: { code?: unknown; message?: unknown } };
  if (!response.ok) {
    // Log only the provider error code, never tokens or URLs.
    console.error("instagram_publish_request_failed", { path: path.split("/").pop(), status: response.status, code: json.error?.code });
    throw new Error(typeof json.error?.message === "string" ? json.error.message.slice(0, 300) : "Falha na API do Instagram");
  }
  return json;
}

type Admin = (typeof import("@/integrations/supabase/client.server"))["supabaseAdmin"];

async function userToken(db: Admin, userId: string, key: string) {
  const { data } = await db.from("social_tokens").select("token_ciphertext").eq("user_id", userId).eq("platform", "instagram").maybeSingle();
  return data ? decryptToken(data.token_ciphertext, key, userId) : null;
}

async function fail(db: Admin, id: string, videoId: string, message: string) {
  await db.from("publications").update({ status: "failed", error: message }).eq("id", id);
  await db.from("videos").update({ status: "failed" }).eq("id", videoId);
}

/** Phase 1: for every due slot, reserve the next video and create an Instagram Reels container. */
async function startDue(db: Admin, key: string, now: Date) {
  const { data: slots } = await db.from("weekly_slots").select("user_id, day, time");
  const byUser = new Map<string, { day: number; time: string }[]>();
  for (const s of slots ?? []) byUser.set(s.user_id, [...(byUser.get(s.user_id) ?? []), s]);
  for (const [userId, userSlots] of byUser) {
    const { data: profile } = await db.from("profiles").select("timezone, paused").eq("id", userId).maybeSingle();
    if (!profile || profile.paused) continue;
    for (const at of dueOccurrences(userSlots, profile.timezone, now, WINDOW_MINUTES)) {
      const { data: account } = await db.from("social_accounts").select("provider_account_id")
        .eq("user_id", userId).eq("platform", "instagram").eq("status", "connected").order("connected_at").limit(1).maybeSingle();
      if (!account) continue;
      const { data: existing } = await db.from("publications").select("id").eq("user_id", userId).eq("platform", "instagram").eq("scheduled_at", at.toISOString()).neq("status", "cancelled").maybeSingle();
      if (existing) continue;
      const { data: video } = await db.from("videos").select("id, path, metadata").eq("user_id", userId)
        .in("status", ["imported", "customizing", "review", "approved"]).order("created_at").limit(1).maybeSingle();
      if (!video) continue;
      // The unique (user, platform, scheduled_at) index makes this reservation race-safe.
      const { data: pub, error } = await db.from("publications").insert({
        user_id: userId, video_id: video.id, platform: "instagram", scheduled_at: at.toISOString(), status: "processing",
        metadata: { account_id: account.provider_account_id },
      }).select("id").single();
      if (error || !pub) continue;
      await db.from("videos").update({ status: "scheduled" }).eq("id", video.id);
      try {
        const token = await userToken(db, userId, key);
        if (!token) throw new Error("Conta do Instagram sem autorização. Conecte novamente.");
        const { data: signed } = await db.storage.from(BUCKET).createSignedUrl(video.path, 3600);
        if (!signed) throw new Error("Não foi possível preparar o arquivo do vídeo.");
        const draft = readCaption(video.metadata, "instagram");
        const container = await graph(`${account.provider_account_id}/media`, token, {
          method: "POST",
          params: { media_type: "REELS", video_url: signed.signedUrl, caption: instagramCaption(draft.caption, draft.hashtags), share_to_feed: "true" },
        });
        if (typeof container["id"] !== "string") throw new Error("Resposta inesperada do Instagram.");
        await db.from("publications").update({ metadata: { account_id: account.provider_account_id, container_id: container["id"] } }).eq("id", pub.id);
      } catch (e) {
        await fail(db, pub.id, video.id, e instanceof Error ? e.message : "Falha ao enviar o vídeo.");
      }
    }
  }
}

/** Phase 2: publish containers Instagram has finished processing. */
async function finishProcessing(db: Admin, key: string, now: Date) {
  const { data: pubs } = await db.from("publications").select("id, user_id, video_id, metadata, scheduled_at").eq("platform", "instagram").eq("status", "processing").limit(25);
  for (const pub of pubs ?? []) {
    const meta = (pub.metadata ?? {}) as Record<string, unknown>;
    const containerId = meta["container_id"], accountId = meta["account_id"];
    if (typeof containerId !== "string" || typeof accountId !== "string") {
      if (now.getTime() - new Date(pub.scheduled_at).getTime() > 3600000) await fail(db, pub.id, pub.video_id, "O envio não foi concluído.");
      continue;
    }
    try {
      const token = await userToken(db, pub.user_id, key);
      if (!token) throw new Error("Conta do Instagram sem autorização. Conecte novamente.");
      const status = await graph(containerId, token, { params: { fields: "status_code" } });
      if (status["status_code"] === "ERROR" || status["status_code"] === "EXPIRED") throw new Error("O Instagram não conseguiu processar o vídeo (formato ou duração inválidos).");
      if (status["status_code"] !== "FINISHED") {
        if (now.getTime() - new Date(pub.scheduled_at).getTime() > 2 * 3600000) throw new Error("O Instagram demorou demais para processar o vídeo.");
        continue;
      }
      const published = await graph(`${accountId}/media_publish`, token, { method: "POST", params: { creation_id: containerId } });
      if (typeof published["id"] !== "string") throw new Error("Resposta inesperada do Instagram.");
      await db.from("publications").update({ status: "published", provider_id: published["id"], error: null }).eq("id", pub.id);
      await db.from("videos").update({ status: "published" }).eq("id", pub.video_id);
    } catch (e) {
      await fail(db, pub.id, pub.video_id, e instanceof Error ? e.message : "Falha ao publicar.");
    }
  }
}

export async function runPublisher(now = new Date()) {
  const key = process.env["SOCIAL_TOKEN_ENCRYPTION_KEY"];
  if (!key) return { ok: false };
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  await finishProcessing(supabaseAdmin, key, now);
  await startDue(supabaseAdmin, key, now);
  return { ok: true };
}
