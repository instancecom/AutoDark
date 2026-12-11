import { createClient } from "npm:@supabase/supabase-js@2";
const json = (body: unknown, status=200) => new Response(JSON.stringify(body), { status, headers: { "content-type":"application/json" } });
const sha256 = async (value:string) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value)))).map(b=>b.toString(16).padStart(2,"0")).join("");
const telegram = async (token:string, method:string, payload?:Record<string,unknown>) => {
  const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, { method:"POST", headers:{"content-type":"application/json"}, body:JSON.stringify(payload ?? {}) });
  const result = await response.json();
  if (!response.ok || !result.ok) throw new Error(String(result.description ?? `Telegram API error: ${method}`));
  return result.result;
};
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
    // Keep destination status in sync when an administrator removes the bot.
    const membership = update.my_chat_member;
    if (membership?.chat?.id && ["group","supergroup","channel"].includes(membership.chat.type)) {
      const member = membership.new_chat_member ?? {};
      const removed = member.status === "left" || member.status === "kicked";
      const canPost = membership.chat.type === "channel"
        ? member.status === "administrator" && member.can_post_messages === true
        : ["administrator","creator","member"].includes(member.status) || (member.status === "restricted" && member.can_send_messages === true);
      await db.from("telegram_destinations").update({
        status: removed ? "disconnected" : "connected",
        bot_can_post: !removed && canPost,
        updated_at: new Date().toISOString(),
      }).eq("chat_id",String(membership.chat.id));
      return json({ok:true});
    }
    const msg = update.message ?? update.channel_post;
    const chat = msg?.chat;
    const text = typeof msg?.text === "string" ? msg.text.trim() : "";
    const match = text.match(/^\/connect(?:@\w+)?\s+([A-F0-9]{16})$/i);
    if (!chat || !match || !["group","supergroup","channel"].includes(chat.type)) return json({ok:true});

    // Verify the bot can actually publish before consuming the user's one-time code.
    const me = await telegram(token,"getMe") as {id:number};
    const member = await telegram(token,"getChatMember",{chat_id:chat.id,user_id:me.id}) as {status:string;can_post_messages?:boolean;can_send_messages?:boolean};
    const canPost = chat.type === "channel"
      ? member.status === "administrator" && member.can_post_messages === true
      : ["administrator","creator","member"].includes(member.status) || (member.status === "restricted" && member.can_send_messages === true);
    if (!canPost) {
      await telegram(token,"sendMessage",{chat_id:chat.id,text:chat.type === "channel" ? "Para conectar este canal, torne o bot administrador e permita publicar mensagens." : "O bot precisa ter permissão para enviar mensagens neste grupo."});
      return json({ok:true});
    }

    const codeHash = await sha256(match[1].toUpperCase());
    // Conditional UPDATE makes code consumption one-use even if Telegram retries the same update.
    const now = new Date().toISOString();
    const { data: code, error: codeError } = await db.from("telegram_connect_codes")
      .update({used_at:now}).eq("code_hash",codeHash).is("used_at",null).gt("expires_at",now)
      .select("id,user_id").maybeSingle();
    if (codeError || !code) return json({ok:true});

    const chatId = String(chat.id);
    const { data: existing, error: lookupError } = await db.from("telegram_destinations").select("id,user_id").eq("chat_id",chatId).maybeSingle();
    if (lookupError) throw lookupError;
    if (existing && existing.user_id !== code.user_id) {
      await telegram(token,"sendMessage",{chat_id:chat.id,text:"Este grupo/canal já está vinculado a outra conta AutoDark. Remova o vínculo anterior antes de conectar novamente."});
      return json({ok:true});
    }
    const title = String(chat.title ?? chat.username ?? "Destino Telegram").slice(0,255);
    const destination = {user_id:code.user_id,chat_id:chatId,chat_type:chat.type,title,username:chat.username ?? null,status:"connected",bot_can_post:true,updated_at:now};
    if (existing) {
      const {error} = await db.from("telegram_destinations").update(destination).eq("id",existing.id).eq("user_id",code.user_id);
      if (error) throw error;
    } else {
      const {error} = await db.from("telegram_destinations").insert(destination);
      if (error) {
        // A unique-chat race must never transfer a destination to another account.
        const {data: raced} = await db.from("telegram_destinations").select("user_id").eq("chat_id",chatId).maybeSingle();
        if (!raced || raced.user_id !== code.user_id) {
          await telegram(token,"sendMessage",{chat_id:chat.id,text:"Este grupo/canal já está vinculado a outra conta AutoDark."});
          return json({ok:true});
        }
        throw error;
      }
    }
    await telegram(token,"sendMessage",{chat_id:chat.id,text:"Grupo/canal conectado ao AutoDark com sucesso! Você já pode gerenciar suas publicações pela plataforma."});
    return json({ok:true});
  } catch(error) {
    console.error("telegram-webhook:",error);
    return json({error:"Internal error"},500);
  }
});
