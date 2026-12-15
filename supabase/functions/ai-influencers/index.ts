import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "authorization, apikey, content-type, x-client-info",
  "access-control-allow-methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...cors, "content-type": "application/json", "cache-control": "no-store" },
});
const env = (name: string) => Deno.env.get(name) ?? "";
function clients() {
  const url = env("SUPABASE_URL");
  const service = env("SUPABASE_SERVICE_ROLE_KEY") || env("SUPABASE_SECRET_KEY");
  if (!url || !service) throw new Error("Configuração indisponível.");
  return { admin: createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } }) };
}
const safeStatusUrl = (value: unknown) => {
  const url = String(value ?? "");
  if (!url.startsWith("https://api.higgsfield.ai/requests/")) throw new Error("Endereço de consulta inválido.");
  return url;
};
async function providerJson(url: string, init: RequestInit) {
  const response = await fetch(url, init);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = data?.error?.message || data?.message || "A geração não pôde ser iniciada.";
    throw new Error(String(message).slice(0, 400));
  }
  return data;
}
function credentials() {
  const key = env("HIGGSFIELD_API_KEY");
  if (!key) throw new Error("A geração ainda não está configurada.");
  return { authorization: "Key " + key, "content-type": "application/json" };
}
async function storeRemoteFile(admin: ReturnType<typeof clients>["admin"], userId: string, url: string, kind: "image"|"video") {
  const response = await fetch(url);
  if (!response.ok) throw new Error("Não foi possível salvar o arquivo gerado.");
  const bytes = new Uint8Array(await response.arrayBuffer());
  const max = kind === "video" ? 100 * 1024 * 1024 : 15 * 1024 * 1024;
  if (bytes.byteLength > max) throw new Error("O arquivo gerado excede o limite permitido.");
  const ext = kind === "video" ? "mp4" : "jpg";
  const path = userId + "/ai-influencers/" + crypto.randomUUID() + "." + ext;
  const { error } = await admin.storage.from("autodark-media").upload(path, bytes, {
    contentType: kind === "video" ? "video/mp4" : (response.headers.get("content-type") || "image/jpeg"),
    upsert: false,
  });
  if (error) throw new Error("Não foi possível guardar o arquivo gerado.");
  return path;
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (request.method !== "POST") return json({ error: "Método não permitido." }, 405);
  try {
    const token = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
    if (!token) return json({ error: "Sessão inválida." }, 401);
    const { admin } = clients();
    const { data: authData, error: authError } = await admin.auth.getUser(token);
    if (authError || !authData.user) return json({ error: "Sessão expirada. Entre novamente." }, 401);
    const userId = authData.user.id;
    const body = await request.json();
    const action = String(body.action ?? "");
    const apiHeaders = credentials();

    if (action === "get_usage") {
      const { data, error } = await admin.rpc("get_ai_influencer_entitlement", { p_user_id: userId });
      if (error) throw new Error("Não foi possível consultar seu limite mensal.");
      return json({ usage: data });
    }

    if (action === "create_character") {
      const name = String(body.name ?? "").trim().slice(0, 60);
      const description = String(body.description ?? "").trim().slice(0, 500);
      const visualPrompt = String(body.visual_prompt ?? "").trim().slice(0, 900);
      if (name.length < 2 || visualPrompt.length < 20) return json({ error: "Informe um nome e uma descrição visual mais detalhada." }, 400);
      const { data: entitlement, error: entitlementError } = await admin.rpc("get_ai_influencer_entitlement", { p_user_id: userId });
      if (entitlementError) throw new Error("Não foi possível consultar seu plano.");
      if (entitlement.characters_limit !== -1 && entitlement.characters_used >= entitlement.characters_limit) {
        return json({ error: "Seu plano permite até " + entitlement.characters_limit + " personagem(ns). Faça upgrade para criar mais." }, 403);
      }

      const characterUsage = await admin.rpc("reserve_api_usage", {
        p_user_id: userId, p_provider: "higgsfield", p_feature: "character_generation",
        p_quantity: 1, p_unit: "requests", p_idempotency_key: "higgsfield-character:" + crypto.randomUUID(),
      });
      if (characterUsage.error) throw new Error("Não foi possível validar o limite de geração de personagens.");
      if (!characterUsage.data?.allowed) return json({ error: "Você atingiu o limite mensal de gerações de personagens." }, 403);

      let requestResult: any;
      try {
        requestResult = await providerJson("https://api.higgsfield.ai/higgsfield/ai-influencer", {
          method: "POST", headers: apiHeaders,
          body: JSON.stringify({
            tier: "normal",
            brief: "Create a fictional adult human brand influencer. Name: " + name + ". Personality: " + description + ". Visual direction: " + visualPrompt + ". Photorealistic, commercially usable, consistent identity, tasteful styling.",
            selection: {},
          }),
        });
      } catch (error) {
        if (characterUsage.data?.reservation_id) await admin.rpc("release_api_usage", { p_reservation_id: characterUsage.data.reservation_id });
        throw error;
      }

      if (characterUsage.data?.reservation_id) {
        const { error: usageError } = await admin.rpc("settle_api_usage", { p_reservation_id: characterUsage.data.reservation_id, p_actual_quantity: 1 });
        if (usageError) throw new Error("A geração foi enviada, mas não foi possível registrar o consumo. A reserva foi mantida.");
      }

      const requestId = String(requestResult.request_id ?? "");
      const statusUrl = safeStatusUrl(requestResult.status_url);
      if (!requestId) throw new Error("O serviço não retornou o identificador do personagem.");
      const { data: character, error: insertError } = await admin.from("ai_influencers").insert({
        user_id: userId, name, description, visual_prompt: visualPrompt,
        higgsfield_request_id: requestId, higgsfield_status_url: statusUrl, avatar_status: "training",
      }).select("id,name,description,image_path,higgsfield_request_id,avatar_status,created_at").single();
      if (insertError) throw new Error("Não foi possível salvar o personagem.");
      return json({ character });
    }

    if (action === "generate_script") {
      const groqKey = env("GROQ_API_KEY");
      if (!groqKey) return json({ error: "O assistente de roteiros está temporariamente indisponível." }, 503);
      const productName = String(body.product_name ?? "").trim().slice(0, 120);
      const productDescription = String(body.product_description ?? "").trim().slice(0, 1800);
      const tone = String(body.tone ?? "natural e persuasivo").slice(0, 100);
      if (productName.length < 2 || productDescription.length < 10) return json({ error: "Informe o nome e os detalhes do produto." }, 400);

      const scriptMaxTokens = 450;
      const scriptReservedTokens = scriptMaxTokens + Math.ceil((productName.length + productDescription.length + tone.length + 600) / 3.5);
      const scriptUsage = await admin.rpc("reserve_api_usage", {
        p_user_id: userId, p_provider: "groq", p_feature: "script_generation",
        p_quantity: scriptReservedTokens, p_unit: "tokens", p_idempotency_key: "groq-script:" + crypto.randomUUID(),
      });
      if (scriptUsage.error) throw new Error("Não foi possível validar seu limite de IA.");
      if (!scriptUsage.data?.allowed) return json({ error: "Você atingiu seu limite mensal de roteiros com IA." }, 403);

      let result: any;
      try {
        result = await providerJson("https://api.groq.com/openai/v1/chat/completions", {
          method: "POST", headers: { authorization: "Bearer " + groqKey, "content-type": "application/json" },
          body: JSON.stringify({
            model: "llama-3.3-70b-versatile", temperature: 0.7, max_tokens: scriptMaxTokens,
            messages: [
              { role: "system", content: "Escreva roteiros curtos para vídeos de divulgação com influenciadores virtuais. Português brasileiro, fala natural de 10 a 30 segundos. Não invente benefícios, resultados, preços, depoimentos, certificações ou características não informadas. Entregue apenas a fala." },
              { role: "user", content: "Produto: " + productName + "\nInformações confirmadas: " + productDescription + "\nTom: " + tone },
            ],
          }),
        });
      } catch (error) {
        if (scriptUsage.data?.reservation_id) await admin.rpc("release_api_usage", { p_reservation_id: scriptUsage.data.reservation_id });
        throw error;
      }

      if (scriptUsage.data?.reservation_id) {
        const { error: usageError } = await admin.rpc("settle_api_usage", {
          p_reservation_id: scriptUsage.data.reservation_id,
          p_actual_quantity: Number(result.usage?.total_tokens ?? scriptMaxTokens),
        });
        if (usageError) throw new Error("O roteiro foi gerado, mas não foi possível registrar o consumo. A reserva foi mantida.");
      }

      const script = String(result.choices?.[0]?.message?.content ?? "").trim().slice(0, 4000);
      if (!script) throw new Error("Não foi possível criar o roteiro.");
      return json({ script });
    }

    if (action === "create_video") {
      const influencerId = String(body.influencer_id ?? "");
      const script = String(body.script ?? "").trim().slice(0, 4000);
      const productName = String(body.product_name ?? "").trim().slice(0, 120);
      const productDescription = String(body.product_description ?? "").trim().slice(0, 1800);
      const aspectRatio = ["9:16", "1:1", "16:9"].includes(body.aspect_ratio) ? body.aspect_ratio : "9:16";
      const duration = [5, 10, 15].includes(Number(body.duration_seconds)) ? Number(body.duration_seconds) : 5;
      if (!influencerId || script.length < 10 || productName.length < 2) return json({ error: "Confira o personagem, produto e roteiro." }, 400);
      const { data: influencer, error: influencerError } = await admin.from("ai_influencers")
        .select("id,name,image_path,avatar_status").eq("id", influencerId).eq("user_id", userId).single();
      if (influencerError || !influencer) return json({ error: "Personagem não encontrado." }, 404);
      if (influencer.avatar_status !== "ready" || !influencer.image_path) return json({ error: "O personagem ainda está sendo preparado." }, 409);
      const { data: signed, error: signedError } = await admin.storage.from("autodark-media").createSignedUrl(influencer.image_path, 3600);
      if (signedError || !signed?.signedUrl) throw new Error("Não foi possível acessar a imagem do personagem.");

      const { data: legacyReservation, error: legacyQuotaError } = await admin.rpc("reserve_ai_influencer_video", { p_user_id: userId, p_seconds: duration });
      if (legacyQuotaError) throw new Error("Não foi possível reservar uma geração.");
      if (!legacyReservation?.allowed) return json({ error: "Você atingiu o limite de " + legacyReservation.video_seconds_limit + " segundos de vídeo deste mês. Seu limite renova no próximo mês.", usage: legacyReservation }, 403);

      const centralReservation = await admin.rpc("reserve_api_usage", {
        p_user_id: userId, p_provider: "higgsfield", p_feature: "video_generation",
        p_quantity: duration, p_unit: "seconds", p_idempotency_key: "higgsfield-video:" + crypto.randomUUID(),
      });
      if (centralReservation.error || !centralReservation.data?.allowed) {
        await admin.rpc("release_ai_influencer_video", { p_user_id: userId, p_seconds: duration });
        if (centralReservation.error) throw new Error("Não foi possível validar o limite central de vídeo.");
        return json({ error: "Você atingiu seu limite mensal de consumo de vídeos IA." }, 403);
      }

      const { data: video, error: videoInsertError } = await admin.from("ai_influencer_videos").insert({
        user_id: userId, influencer_id: influencerId, product_name: productName,
        product_description: productDescription, script, aspect_ratio, duration_seconds: duration,
        quota_seconds: duration, usage_reservation_id: centralReservation.data.reservation_id ?? null, status: "processing",
      }).select("id").single();
      if (videoInsertError) {
        await admin.rpc("release_ai_influencer_video", { p_user_id: userId, p_seconds: duration });
        if (centralReservation.data.reservation_id) await admin.rpc("release_api_usage", { p_reservation_id: centralReservation.data.reservation_id });
        throw new Error("Não foi possível iniciar a geração.");
      }

      try {
        const prompt = "Create a vertical commercial UGC video featuring the exact same adult fictional influencer shown in the reference image. The influencer presents " + productName + " naturally to camera, with realistic gestures, expressive face and product-focused storytelling. Product details: " + productDescription + ". The influencer speaks Brazilian Portuguese and says exactly: " + script + ". Keep the person visually consistent. No subtitles, no logos, no extra text. Aspect ratio " + aspectRatio + ".";
        const generated = await providerJson("https://api.higgsfield.ai/bytedance/seedance-2.0/reference-to-video", {
          method: "POST", headers: { ...apiHeaders, "Idempotency-Key": video.id },
          body: JSON.stringify({ image_urls: [signed.signedUrl], prompt, duration, resolution: "720p", aspect_ratio: aspectRatio, generate_audio: true }),
        });
        const requestId = String(generated.request_id ?? "");
        const statusUrl = safeStatusUrl(generated.status_url);
        if (!requestId) throw new Error("O serviço não retornou o identificador do vídeo.");
        await admin.from("ai_influencer_videos").update({ provider_video_id: requestId, provider_status_url: statusUrl, status: "processing" })
          .eq("id", video.id).eq("user_id", userId);
        return json({ video_id: video.id, provider_video_id: requestId, status: "processing" });
      } catch (error) {
        await admin.from("ai_influencer_videos").update({ status: "failed", error_message: String(error).slice(0, 500) }).eq("id", video.id).eq("user_id", userId);
        await admin.rpc("release_ai_influencer_video", { p_user_id: userId, p_video_id: video.id });
        if (centralReservation.data.reservation_id) await admin.rpc("release_api_usage", { p_reservation_id: centralReservation.data.reservation_id });
        throw error;
      }
    }

    if (action === "refresh_character") {
      const influencerId = String(body.influencer_id ?? "");
      const { data: influencer, error } = await admin.from("ai_influencers")
        .select("id,higgsfield_status_url,avatar_status").eq("id", influencerId).eq("user_id", userId).single();
      if (error || !influencer?.higgsfield_status_url) return json({ error: "Personagem não encontrado." }, 404);
      const statusResult = await providerJson(safeStatusUrl(influencer.higgsfield_status_url), { method: "GET", headers: { authorization: apiHeaders.authorization, accept: "application/json" } });
      const status = String(statusResult.status ?? "").toLowerCase();
      if (status === "completed") {
        const imageUrl = statusResult.images?.[0]?.url;
        if (!imageUrl) throw new Error("A imagem do personagem não foi retornada.");
        const imagePath = await storeRemoteFile(admin, userId, imageUrl, "image");
        const { data: updated, error: updateError } = await admin.from("ai_influencers").update({ image_path: imagePath, avatar_status: "ready", updated_at: new Date().toISOString() })
          .eq("id", influencerId).eq("user_id", userId).select("id,avatar_status,image_path").single();
        if (updateError) throw new Error("Não foi possível salvar o personagem.");
        return json({ character: updated });
      }
      if (["failed","error","cancelled"].includes(status)) {
        await admin.from("ai_influencers").update({ avatar_status: "failed" }).eq("id", influencerId).eq("user_id", userId);
        return json({ character: { id: influencerId, avatar_status: "failed" } });
      }
      return json({ character: { id: influencerId, avatar_status: "training" } });
    }

    if (action === "refresh_video") {
      const videoId = String(body.video_id ?? "");
      const { data: video, error } = await admin.from("ai_influencer_videos")
        .select("id,provider_video_id,provider_status_url,status,usage_reservation_id,quota_seconds")
        .eq("id", videoId).eq("user_id", userId).single();
      if (error || !video?.provider_status_url) return json({ error: "Vídeo não encontrado." }, 404);
      const statusResult = await providerJson(safeStatusUrl(video.provider_status_url), { method: "GET", headers: { authorization: apiHeaders.authorization, accept: "application/json" } });
      const status = String(statusResult.status ?? "").toLowerCase();
      if (status === "completed") {
        const remoteUrl = (typeof statusResult.video === "string" ? statusResult.video : statusResult.video?.url) ?? statusResult.video_url ?? statusResult.output?.url ?? statusResult.files?.[0]?.url;
        if (!remoteUrl) throw new Error("O vídeo finalizado não foi retornado.");
        const videoPath = await storeRemoteFile(admin, userId, remoteUrl, "video");
        const { data: updated, error: updateError } = await admin.from("ai_influencer_videos").update({
          status: "completed", video_path: videoPath, updated_at: new Date().toISOString(), error_message: null,
        }).eq("id", videoId).eq("user_id", userId).select("id,status,video_path,provider_video_id,product_name,script,created_at").single();
        if (updateError) throw new Error("Não foi possível salvar o vídeo.");
        if (video.usage_reservation_id) {
          const { error: usageError } = await admin.rpc("settle_api_usage", {
            p_reservation_id: video.usage_reservation_id, p_actual_quantity: video.quota_seconds ?? 5,
          });
          if (usageError) throw new Error("O vídeo foi concluído, mas não foi possível registrar o consumo reservado.");
        }
        return json({ video: updated });
      }
      if (["failed", "error", "cancelled"].includes(status)) {
        const { data: updated } = await admin.from("ai_influencer_videos").update({
          status: "failed", error_message: String(statusResult.error?.message ?? statusResult.error ?? "A geração não foi concluída.").slice(0, 500),
        }).eq("id", videoId).eq("user_id", userId).select("id,status,error_message").single();
        await admin.rpc("release_ai_influencer_video", { p_user_id: userId, p_video_id: videoId });
        if (video.usage_reservation_id) await admin.rpc("release_api_usage", { p_reservation_id: video.usage_reservation_id });
        return json({ video: updated });
      }
      return json({ video: { id: videoId, status: "processing" } });
    }

    return json({ error: "Ação não reconhecida." }, 400);
  } catch (error) {
    console.error("AI influencer error:", error);
    return json({ error: error instanceof Error ? error.message : "Ocorreu um erro inesperado." }, 500);
  }
});
