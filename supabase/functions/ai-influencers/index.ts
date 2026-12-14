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
  const admin = createClient(url, service, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        const headers = new Headers(input instanceof Request ? input.headers : undefined);
        if (init?.headers) new Headers(init.headers).forEach((value, key) => headers.set(key, value));
        if (service.startsWith("sb_secret_") && headers.get("Authorization") === `Bearer ${service}`) headers.delete("Authorization");
        return fetch(input, { ...init, headers });
      },
    },
  });
  return { admin };
}
async function providerJson(url: string, init: RequestInit) {
  const response = await fetch(url, init);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = data?.error?.message || data?.message || "O serviço de geração não conseguiu concluir a solicitação.";
    throw new Error(String(message).slice(0, 500));
  }
  return data;
}
Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (request.method !== "POST") return json({ error: "Método não permitido." }, 405);
  try {
    const authorization = request.headers.get("authorization") ?? "";
    const token = authorization.replace(/^Bearer\s+/i, "");
    if (!token) return json({ error: "Sessão inválida." }, 401);
    const { admin } = clients();
    const { data: authData, error: authError } = await admin.auth.getUser(token);
    if (authError || !authData.user) return json({ error: "Sessão expirada. Entre novamente." }, 401);
    const userId = authData.user.id;
    const body = await request.json();
    const action = String(body.action ?? "");

    if (action === "create_character") {
      const name = String(body.name ?? "").trim().slice(0, 60);
      const description = String(body.description ?? "").trim().slice(0, 500);
      const visualPrompt = String(body.visual_prompt ?? "").trim().slice(0, 900);
      if (name.length < 2 || visualPrompt.length < 20) return json({ error: "Informe um nome e uma descrição visual mais detalhada." }, 400);
      const falKey = env("FAL_KEY");
      const heygenKey = env("HEYGEN_API_KEY");
      if (!falKey || !heygenKey) return json({ error: "A geração ainda não está configurada. Adicione as chaves necessárias nas configurações do projeto." }, 503);

      const imageResult = await providerJson("https://fal.run/fal-ai/flux-2", {
        method: "POST",
        headers: { authorization: "Key " + falKey, "content-type": "application/json" },
        body: JSON.stringify({
          prompt: "Photorealistic virtual brand ambassador portrait, one consistent fictional adult person, " + visualPrompt + ". Natural skin texture, professional commercial photography, head and shoulders, direct eye contact, clean uncluttered background, no text, no watermark.",
          image_size: { width: 1024, height: 1280 },
          num_images: 1,
          enable_safety_checker: true,
        }),
      });
      const imageUrl = imageResult.images?.[0]?.url;
      if (!imageUrl) throw new Error("Não foi possível gerar a imagem do personagem.");
      const imageResponse = await fetch(imageUrl);
      if (!imageResponse.ok) throw new Error("Não foi possível salvar a imagem gerada.");
      const imageBytes = new Uint8Array(await imageResponse.arrayBuffer());
      if (imageBytes.byteLength > 12 * 1024 * 1024) throw new Error("A imagem gerada excedeu o limite permitido.");
      const imagePath = userId + "/ai-influencers/" + crypto.randomUUID() + ".jpg";
      const { error: uploadError } = await admin.storage.from("autodark-media").upload(imagePath, imageBytes, {
        contentType: imageResponse.headers.get("content-type") || "image/jpeg", upsert: false,
      });
      if (uploadError) throw new Error("Não foi possível guardar a imagem do personagem.");

      const avatarResult = await providerJson("https://api.heygen.com/v3/avatars", {
        method: "POST",
        headers: { "x-api-key": heygenKey, "content-type": "application/json" },
        body: JSON.stringify({
          type: "prompt",
          name,
          prompt: "Create a consistent photorealistic adult virtual brand ambassador based on the reference image. Preserve the same face, hairstyle, skin tone and overall identity. Natural commercial presenter appearance.",
          reference_images: [{ type: "url", url: imageUrl }],
          aspect_ratio: "4:5",
        }),
      });
      const avatarItem = avatarResult.data?.avatar_item;
      const avatarGroup = avatarResult.data?.avatar_group;
      if (!avatarItem?.id) throw new Error("O personagem foi criado, mas o serviço não retornou o identificador do avatar.");
      const { data: character, error: insertError } = await admin.from("ai_influencers").insert({
        user_id: userId, name, description, visual_prompt: visualPrompt, image_path: imagePath,
        heygen_avatar_id: avatarItem.id, heygen_group_id: avatarGroup?.id ?? avatarItem.group_id ?? null,
        avatar_status: avatarItem.status === "completed" ? "ready" : "training",
      }).select("id,name,description,image_path,heygen_avatar_id,heygen_group_id,avatar_status,created_at").single();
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
      const result = await providerJson("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: { authorization: "Bearer " + groqKey, "content-type": "application/json" },
        body: JSON.stringify({
          model: "llama-3.3-70b-versatile", temperature: 0.7, max_tokens: 450,
          messages: [
            { role: "system", content: "Você escreve roteiros curtos para vídeos verticais de influenciadores virtuais divulgando produtos. Escreva em português brasileiro, com linguagem natural, como uma recomendação honesta. Duração aproximada de 20 a 35 segundos. Não invente benefícios, resultados, preços, depoimentos, certificações ou características que não estejam no briefing. Não prometa cura, ganhos garantidos ou resultados impossíveis. Entregue apenas a fala que será narrada, sem títulos, indicações de cena ou aspas." },
            { role: "user", content: "Produto: " + productName + "\nInformações confirmadas: " + productDescription + "\nTom: " + tone },
          ],
        }),
      });
      const script = String(result.choices?.[0]?.message?.content ?? "").trim().slice(0, 4000);
      if (!script) throw new Error("Não foi possível criar o roteiro.");
      return json({ script });
    }

    if (action === "create_video") {
      const heygenKey = env("HEYGEN_API_KEY");
      if (!heygenKey) return json({ error: "A geração de vídeos ainda não está configurada." }, 503);
      const influencerId = String(body.influencer_id ?? "");
      const script = String(body.script ?? "").trim().slice(0, 4000);
      const productName = String(body.product_name ?? "").trim().slice(0, 120);
      const productDescription = String(body.product_description ?? "").trim().slice(0, 1800);
      const aspectRatio = ["9:16", "1:1", "16:9"].includes(body.aspect_ratio) ? body.aspect_ratio : "9:16";
      if (!influencerId || script.length < 10 || productName.length < 2) return json({ error: "Confira o personagem, produto e roteiro." }, 400);
      const { data: influencer, error: influencerError } = await admin.from("ai_influencers")
        .select("id,name,heygen_avatar_id,avatar_status").eq("id", influencerId).eq("user_id", userId).single();
      if (influencerError || !influencer) return json({ error: "Personagem não encontrado." }, 404);
      if (influencer.avatar_status !== "ready") return json({ error: "O personagem ainda está sendo preparado. Tente novamente em alguns instantes." }, 409);
      const { data: video, error: videoInsertError } = await admin.from("ai_influencer_videos").insert({
        user_id: userId, influencer_id: influencerId, product_name: productName,
        product_description: productDescription, script, aspect_ratio, status: "processing",
      }).select("id").single();
      if (videoInsertError) throw new Error("Não foi possível iniciar a geração.");
      try {
        const generated = await providerJson("https://api.heygen.com/v3/videos", {
          method: "POST",
          headers: { "x-api-key": heygenKey, "content-type": "application/json", "Idempotency-Key": video.id },
          body: JSON.stringify({
            type: "avatar", avatar_id: influencer.heygen_avatar_id, title: productName,
            aspect_ratio: aspectRatio, resolution: "720p", script,
            caption: { file_format: "srt", style: "default" },
            expressiveness: "medium",
          }),
        });
        const providerVideoId = generated.data?.video_id;
        if (!providerVideoId) throw new Error("O serviço não retornou o identificador do vídeo.");
        await admin.from("ai_influencer_videos").update({ provider_video_id: providerVideoId, status: "processing" }).eq("id", video.id).eq("user_id", userId);
        return json({ video_id: video.id, provider_video_id: providerVideoId, status: "processing" });
      } catch (error) {
        await admin.from("ai_influencer_videos").update({ status: "failed", error_message: String(error).slice(0, 500) }).eq("id", video.id).eq("user_id", userId);
        throw error;
      }
    }

    if (action === "refresh_video") {
      const videoId = String(body.video_id ?? "");
      const { data: video, error: videoError } = await admin.from("ai_influencer_videos")
        .select("id,provider_video_id").eq("id", videoId).eq("user_id", userId).single();
      if (videoError || !video?.provider_video_id) return json({ error: "Vídeo não encontrado." }, 404);
      const statusResult = await providerJson("https://api.heygen.com/v3/videos/" + encodeURIComponent(video.provider_video_id), {
        method: "GET", headers: { "x-api-key": heygenKey, accept: "application/json" },
      });
      const details = statusResult.data ?? {};
      const status = String(details.status ?? "").toLowerCase();
      const videoUrl = details.video_url ?? details.url ?? null;
      const failed = ["failed", "error"].includes(status);
      const completed = ["completed", "success"].includes(status) && Boolean(videoUrl);
      const patch = {
        status: failed ? "failed" : completed ? "completed" : "processing",
        video_url: completed ? videoUrl : null,
        error_message: failed ? String(details.failure_message ?? details.error?.message ?? details.error ?? "A geração não foi concluída.") : null,
        updated_at: new Date().toISOString(),
      };
      const { data: updated, error: updateError } = await admin.from("ai_influencer_videos").update(patch).eq("id", videoId).eq("user_id", userId)
        .select("id,status,video_url,error_message,provider_video_id,product_name,script,created_at").single();
      if (updateError) throw new Error("Não foi possível atualizar o status.");
      return json({ video: updated });
    }

    if (action === "refresh_character") {
      const heygenKey = env("HEYGEN_API_KEY");
      if (!heygenKey) return json({ error: "A conexão de vídeo ainda não está configurada." }, 503);
      const influencerId = String(body.influencer_id ?? "");
      const { data: influencer, error: influencerError } = await admin.from("ai_influencers")
        .select("id,heygen_group_id").eq("id", influencerId).eq("user_id", userId).single();
      if (influencerError || !influencer?.heygen_group_id) return json({ error: "Personagem não encontrado." }, 404);
      const statusResult = await providerJson("https://api.heygen.com/v3/avatars/" + encodeURIComponent(influencer.heygen_group_id), {
        method: "GET", headers: { "x-api-key": heygenKey, accept: "application/json" },
      });
      const status = String(statusResult.data?.status ?? "").toLowerCase();
      const avatarStatus = status === "completed" ? "ready" : ["failed", "error"].includes(status) ? "failed" : "training";
      const { data: updated, error: updateError } = await admin.from("ai_influencers").update({ avatar_status: avatarStatus, updated_at: new Date().toISOString() })
        .eq("id", influencerId).eq("user_id", userId).select("id,avatar_status").single();
      if (updateError) throw new Error("Não foi possível atualizar o personagem.");
      return json({ character: updated });
    }

    return json({ error: "Ação não reconhecida." }, 400);
  } catch (error) {
    console.error("AI influencer error:", error);
    return json({ error: error instanceof Error ? error.message : "Ocorreu um erro inesperado." }, 500);
  }
});
