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

async function channelToken(db: Admin, channelId: string, key: string) {
  const { data: account } = await db.from("social_accounts" as any).select("connection_id")
    .eq("id", channelId).eq("platform", "instagram").eq("status", "connected").maybeSingle();
  if (!account?.connection_id) return null;
  const { data: connection } = await db.from("social_connections" as any)
    .select("token_ciphertext, encryption_subject").eq("id", account.connection_id).maybeSingle();
  return connection ? decryptToken(connection.token_ciphertext, key, connection.encryption_subject) : null;
}

async function fail(db: Admin, id: string, videoId: string, message: string) {
  await db.from("publications" as any).update({ status: "failed", error: message }).eq("id", id);
  await db.from("videos" as any).update({ status: "failed" }).eq("id", videoId);
}

/** Phase 1: for every due slot, reserve the next video and create an Instagram Reels container. */
async function startDue(db: Admin, key: string, now: Date) {
  const { data: slots } = await db.from("weekly_slots" as any).select("user_id, channel_id, day, time")
    .not("channel_id", "is", null);
  const byChannel = new Map<string, { userId: string; day: number; time: string }[]>();
  for (const slot of slots ?? []) {
    if (!slot.channel_id) continue;
    byChannel.set(slot.channel_id, [...(byChannel.get(slot.channel_id) ?? []), {
      userId: slot.user_id, day: slot.day, time: slot.time,
    }]);
  }
  for (const [channelId, channelSlots] of byChannel) {
    const userId = channelSlots[0]?.userId;
    if (!userId) continue;
    const { data: profile } = await db.from("profiles" as any).select("timezone, plan, subscription_status").eq("id", userId).maybeSingle();
    const { data: account } = await db.from("social_accounts" as any)
      .select("provider_account_id, paused, status").eq("id", channelId)
      .eq("user_id", userId).eq("platform", "instagram").maybeSingle();
    if (!profile || profile.plan !== "complete" || !["active", "trialing"].includes(profile.subscription_status) || !account || account.paused || account.status !== "connected") continue;
    for (const at of dueOccurrences(channelSlots, profile.timezone, now, WINDOW_MINUTES)) {
      const { data: existing } = await db.from("publications" as any).select("id")
        .eq("user_id", userId).eq("channel_id", channelId).eq("platform", "instagram")
        .eq("scheduled_at", at.toISOString()).neq("status", "cancelled").maybeSingle();
      if (existing) continue;
      const { data: video } = await db.from("videos" as any).select("id, path, metadata, media_type, duration, size_bytes")
        .eq("user_id", userId).eq("channel_id", channelId)
        .in("status", ["imported", "customizing", "review", "approved"])
        .order("created_at").limit(1).maybeSingle();
      if (!video) continue;
      const { data: pub, error } = await db.from("publications" as any).insert({
        user_id: userId, channel_id: channelId, video_id: video.id, platform: "instagram",
        scheduled_at: at.toISOString(), status: "processing",
        metadata: { account_id: account.provider_account_id },
      }).select("id").single();
      if (error || !pub) continue;
      await db.from("videos" as any).update({ status: "scheduled" }).eq("id", video.id);
      try {
        const token = await channelToken(db, channelId, key);
        if (!token) throw new Error("Conta do Instagram sem autorização. Conecte novamente.");
        const { data: signed } = await db.storage.from(BUCKET).createSignedUrl(video.path, 3600);
        if (!signed) throw new Error("Não foi possível preparar o arquivo do vídeo.");
        const draft = readCaption(video.metadata, "instagram");
        const metadata = (video.metadata ?? {}) as Record<string, unknown>;
        const requestedFormat = metadata["instagram_format"];
        const format = requestedFormat === "FEED" || requestedFormat === "STORIES" ? requestedFormat : "REELS";
        const isImage = video.media_type === "image";
        if (isImage && format === "REELS") throw new Error("Imagens não podem ser publicadas como Reels. Escolha Feed ou Stories.");
        if (!isImage && format === "STORIES" && (Number(video.duration) < 3 || Number(video.duration) > 60 || Number(video.size_bytes) > 100 * 1024 * 1024)) {
          throw new Error("Para Stories, o vídeo precisa ter entre 3 e 60 segundos e até 100 MB.");
        }
        const mediaParams: Record<string, string> = {
          caption: instagramCaption(draft.caption, draft.hashtags),
        };
        // Meta expects image_url without media_type for a normal Feed photo.
        // Stories and video posts require an explicit media_type.
        if (format === "REELS") mediaParams["media_type"] = "REELS";
        else if (format === "STORIES") mediaParams["media_type"] = "STORIES";
        else if (!isImage) mediaParams["media_type"] = "VIDEO";
        if (isImage) mediaParams["image_url"] = signed.signedUrl;
        else mediaParams["video_url"] = signed.signedUrl;
        if (format === "REELS") mediaParams["share_to_feed"] = "true";
        const container = await graph(`${account.provider_account_id}/media`, token, {
          method: "POST",
          params: mediaParams,
        });
        if (typeof container["id"] !== "string") throw new Error("Resposta inesperada do Instagram.");
        await db.from("publications" as any).update({
          metadata: {
            account_id: account.provider_account_id,
            container_id: container["id"],
            instagram_format: format,
            media_kind: isImage ? "image" : "video",
          },
        }).eq("id", pub.id);
      } catch (e) {
        await fail(db, pub.id, video.id, e instanceof Error ? e.message : "Falha ao enviar o vídeo.");
      }
    }
  }
}

/** Phase 2: publish containers Instagram has finished processing. */
async function finishProcessing(db: Admin, key: string, now: Date) {
  const { data: pubs } = await db.from("publications" as any).select("id, user_id, channel_id, video_id, metadata, scheduled_at").eq("platform", "instagram").eq("status", "processing").limit(25);
  for (const pub of pubs ?? []) {
    const { data: planProfile } = await db.from("profiles" as any)
      .select("plan, subscription_status").eq("id", pub.user_id).maybeSingle();
    if (planProfile?.plan !== "complete" || !["active", "trialing"].includes(planProfile.subscription_status)) {
      await fail(db, pub.id, pub.video_id, "Plano Completo ativo necessário para publicação automática.");
      continue;
    }
    const meta = (pub.metadata ?? {}) as Record<string, unknown>;
    const containerId = meta["container_id"], accountId = meta["account_id"];
    if (typeof containerId !== "string" || typeof accountId !== "string") {
      if (now.getTime() - new Date(pub.scheduled_at).getTime() > 3600000) await fail(db, pub.id, pub.video_id, "O envio não foi concluído.");
      continue;
    }
    try {
      const token = pub.channel_id ? await channelToken(db, pub.channel_id, key) : null;
      if (!token) throw new Error("Conta do Instagram sem autorização. Conecte novamente.");
      if (meta["media_kind"] !== "image") {
        const status = await graph(containerId, token, { params: { fields: "status_code" } });
        if (status["status_code"] === "ERROR" || status["status_code"] === "EXPIRED") throw new Error("O Instagram não conseguiu processar a mídia (formato ou duração inválidos).");
        if (status["status_code"] !== "FINISHED") {
          if (now.getTime() - new Date(pub.scheduled_at).getTime() > 2 * 3600000) throw new Error("O Instagram demorou demais para processar a mídia.");
          continue;
        }
      }
      const published = await graph(`${accountId}/media_publish`, token, { method: "POST", params: { creation_id: containerId } });
      if (typeof published["id"] !== "string") throw new Error("Resposta inesperada do Instagram.");
      await db.from("publications" as any).update({ status: "published", provider_id: published["id"], error: null }).eq("id", pub.id);
      await db.from("videos" as any).update({ status: "published" }).eq("id", pub.video_id);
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
