import { createClient } from "npm:@supabase/supabase-js@2";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info, x-supabase-api-version", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "content-type": "application/json", "cache-control": "no-store" } });
const sha256 = async (value: string) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)))).map((b) => b.toString(16).padStart(2,"0")).join("");
// 64 bits of entropy; hex avoids modulo bias from the previous short base-36 code.
const randomCode = () => Array.from(crypto.getRandomValues(new Uint8Array(8))).map((b) => b.toString(16).padStart(2,"0")).join("").toUpperCase();

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const url = Deno.env.get("SUPABASE_URL") ?? "";
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? Deno.env.get("SUPABASE_SECRET_KEY") ?? "";
  const authHeader = req.headers.get("authorization") ?? "";
  if (!url || !key || !authHeader.startsWith("Bearer ")) return json({ error: "Unauthorized" }, 401);
  const admin = createClient(url, key, { auth: { persistSession: false } });
  const token = authHeader.slice(7);
  const { data: auth, error: authError } = await admin.auth.getUser(token);
  if (authError || !auth.user) return json({ error: "Sessão inválida." }, 401);
  const userId = auth.user.id;
  try {
    const body = await req.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) return json({ error: "Requisição inválida." }, 400);
    if (body.action === "create_code") {
      const botToken = Deno.env.get("TELEGRAM_BOT_TOKEN") ?? "";
      if (!botToken) return json({ error: "O bot oficial ainda não foi configurado." }, 503);
      const botResponse = await fetch(`https://api.telegram.org/bot${botToken}/getMe`);
      const botResult = await botResponse.json();
      if (!botResponse.ok || !botResult.ok || !botResult.result?.username) return json({ error: "Não foi possível validar o bot oficial do Telegram." }, 503);
      const code = randomCode();
      const { error } = await admin.from("telegram_connect_codes").insert({ user_id: userId, code_hash: await sha256(code), expires_at: new Date(Date.now()+10*60*1000).toISOString() });
      if (error) throw error;
      return json({ code, bot_username: botResult.result.username, expires_in_seconds: 600 });
    }
    if (body.action === "publish") {
      const rawIds = Array.isArray(body.destination_ids) ? body.destination_ids : [];
      const destinationIds = [...new Set(rawIds.filter((id: unknown): id is string => typeof id === "string" && /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(id)))].slice(0,50);
      const content = typeof body.content === "string" ? body.content.trim() : "";
      const mediaUrl = typeof body.media_url === "string" && body.media_url.trim() ? body.media_url.trim() : null;
      const mediaType = body.media_type === "photo" || body.media_type === "video" ? body.media_type : null;
      const scheduledAt = body.scheduled_at ? new Date(body.scheduled_at) : new Date();
      if (!destinationIds.length || (!content && !mediaUrl)) return json({ error: "Selecione ao menos um destino e informe texto ou mídia." }, 400);
      if (content.length > (mediaUrl ? 1024 : 4096)) return json({ error: "O texto excede o limite permitido pelo Telegram." }, 400);
      if (mediaUrl) {
        try {
          const parsed = new URL(mediaUrl);
          if (parsed.protocol !== "https:" || !parsed.hostname || parsed.username || parsed.password || !mediaType) throw new Error();
        } catch { return json({ error: "Mídia inválida: informe uma URL HTTPS pública e o tipo." }, 400); }
      }
      if (Number.isNaN(scheduledAt.getTime()) || scheduledAt.getTime() < Date.now()-60000) return json({ error: "Horário de agendamento inválido." }, 400);
      const { data: destinations, error: destError } = await admin.from("telegram_destinations").select("id").eq("user_id",userId).eq("status","connected").eq("bot_can_post",true).in("id",destinationIds);
      if (destError) throw destError;
      if ((destinations ?? []).length !== destinationIds.length) return json({ error: "Um ou mais destinos não pertencem à sua conta, estão desconectados ou não permitem publicações." }, 403);
      const rows = destinationIds.map((destination_id: string) => ({ user_id:userId, destination_id, content, media_url:mediaUrl, media_type:mediaType, scheduled_at:scheduledAt.toISOString(), status:"queued" }));
      const { data, error } = await admin.from("telegram_publications").insert(rows).select("id");
      if (error) throw error;
      return json({ queued: data?.length ?? 0, ids: (data ?? []).map((x: {id:string})=>x.id) }, 202);
    }
    return json({ error: "Ação inválida." }, 400);
  } catch (error) {
    console.error("telegram-api:", error);
    return json({ error: error instanceof Error ? error.message : "Erro interno." }, 500);
  }
});
