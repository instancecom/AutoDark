import { createClient } from "npm:@supabase/supabase-js@2";
const json = (body: unknown, status=200) => new Response(JSON.stringify(body), { status, headers: { "content-type":"application/json" } });
const sha256 = async (value:string) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value)))).map(b=>b.toString(16).padStart(2,"0")).join("");
Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ok:true},405);
  const secret = Deno.env.get("TELEGRAM_WEBHOOK_SECRET") ?? "";
  if (!secret || req.headers.get("x-telegram-bot-api-secret-token") !== secret) return json({error:"Unauthorized"},401);
  const token = Deno.env.get("TELEGRAM_BOT_TOKEN") ?? "";
  const url = Deno.env.get("SUPABASE_URL") ?? "";
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? Deno.env.get("SUPABASE_SECRET_KEY") ?? "";
  if (!token || !url || !key) return json({error:"Telegram integration is not configured."},503);
  const db = createClient(url,key,{auth:{persistSession:false}});
  try {
    const update = await req.json();
    const msg = update.message ?? update.channel_post;
    const chat = msg?.chat;
    const text = typeof msg?.text === "string" ? msg.text.trim() : "";
    const match = text.match(/^\/connect(?:@\w+)?\s+([A-Z0-9]{5,12})$/i);
    if (!chat || !match || !["group","supergroup","channel"].includes(chat.type)) return json({ok:true});
    const codeHash = await sha256(match[1].toUpperCase());
    const { data: code, error: codeError } = await db.from("telegram_connect_codes").select("id,user_id").eq("code_hash",codeHash).is("used_at",null).gt("expires_at",new Date().toISOString()).maybeSingle();
    if (codeError || !code) return json({ok:true});
    const { data: existing } = await db.from("telegram_destinations").select("id,user_id").eq("chat_id",String(chat.id)).maybeSingle();
    if (existing && existing.user_id !== code.user_id) {
      await fetch(`https://api.telegram.org/bot${token}/sendMessage`,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({chat_id:chat.id,text:"Este grupo/canal já está vinculado a outra conta AutoDark."})});
      return json({ok:true});
    }
    const title = String(chat.title ?? chat.username ?? "Destino Telegram").slice(0,255);
    const { error: saveError } = await db.from("telegram_destinations").upsert({ user_id:code.user_id, chat_id:String(chat.id), chat_type:chat.type, title, username:chat.username ?? null, status:"connected", bot_can_post:true, updated_at:new Date().toISOString() },{onConflict:"chat_id"});
    if (saveError) throw saveError;
    await db.from("telegram_connect_codes").update({used_at:new Date().toISOString()}).eq("id",code.id);
    await fetch(`https://api.telegram.org/bot${token}/sendMessage`,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({chat_id:chat.id,text:"Grupo/canal conectado ao AutoDark com sucesso! Você já pode gerenciar suas publicações pela plataforma."})});
    return json({ok:true});
  } catch(error) {
    console.error("telegram-webhook:",error);
    return json({error:"Internal error"},500);
  }
});
