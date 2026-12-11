import { createClient } from "npm:@supabase/supabase-js@2";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "content-type": "application/json", "cache-control": "no-store" } });
const sha256 = async (value: string) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)))).map((b) => b.toString(16).padStart(2,"0")).join("");
const randomCode = () => Array.from(crypto.getRandomValues(new Uint8Array(5))).map((b) => (b % 36).toString(36)).join("").toUpperCase();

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
    if (body.action === "create_code") {
      const code = randomCode();
      const { error } = await admin.from("telegram_connect_codes").insert({ user_id: userId, code_hash: await sha256(code), expires_at: new Date(Date.now()+10*60*1000).toISOString() });
      if (error) throw error;
      return json({ code, expires_in_seconds: 600 });
    }
    if (body.action === "publish") {
      const destinationIds = Array.isArray(body.destination_ids) ? [...new Set(body.destination_ids)].slice(0,50) : [];
      const content = typeof body.content === "string" ? body.content.trim() : "";
      const mediaUrl = typeof body.media_url === "string" ? body.media_url.trim() : null;
      const mediaType = body.media_type === "photo" || body.media_type === "video" ? body.media_type : null;
      const scheduledAt = body.scheduled_at ? new Date(body.scheduled_at) : new Date();
      if (!destinationIds.length || (!content && !mediaUrl)) return json({ error: "Selecione ao menos um destino e informe texto ou mídia." }, 400);
      if (content.length > (mediaUrl ? 1024 : 4096)) return json({ error: "O texto excede o limite permitido pelo Telegram." }, 400);
      if (mediaUrl && (!mediaType || !/^https:\/\//i.test(mediaUrl))) return json({ error: "Mídia inválida: informe uma URL HTTPS e o tipo." }, 400);
      if (Number.isNaN(scheduledAt.getTime()) || scheduledAt.getTime() < Date.now()-60000) return json({ error: "Horário de agendamento inválido." }, 400);
      const { data: destinations, error: destError } = await admin.from("telegram_destinations").select("id").eq("user_id",userId).eq("status","connected").in("id",destinationIds);
      if (destError) throw destError;
      if ((destinations ?? []).length !== destinationIds.length) return json({ error: "Um ou mais destinos não pertencem à sua conta ou estão desconectados." }, 403);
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
