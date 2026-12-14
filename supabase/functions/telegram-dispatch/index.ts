import { createClient } from "npm:@supabase/supabase-js@2";
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{"content-type":"application/json","cache-control":"no-store"}});

function nextOccurrence(value:string, recurrence:string):Date {
  const next=new Date(value);
  if(recurrence==="daily") next.setUTCDate(next.getUTCDate()+1);
  if(recurrence==="weekly") next.setUTCDate(next.getUTCDate()+7);
  if(recurrence==="monthly"){
    const day=next.getUTCDate();
    const targetMonth=next.getUTCMonth()+1;
    const year=next.getUTCFullYear()+Math.floor(targetMonth/12);
    const month=targetMonth%12;
    const lastDay=new Date(Date.UTC(year,month+1,0)).getUTCDate();
    next.setUTCDate(1);
    next.setUTCFullYear(year,month,Math.min(day,lastDay));
  }
  return next;
}
Deno.serve(async(req)=>{
  if(req.method!=="POST") return json({error:"Method not allowed"},405);
  const secret=Deno.env.get("TELEGRAM_DISPATCH_SECRET")??"";
  const received=(req.headers.get("authorization")??"").replace(/^Bearer\s+/i,"");
  if(!secret||received!==secret) return json({error:"Unauthorized"},401);
  const token=Deno.env.get("TELEGRAM_BOT_TOKEN")??"";
  const url=Deno.env.get("SUPABASE_URL")??"";
  const key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??Deno.env.get("SUPABASE_SECRET_KEY")??"";
  if(!token||!url||!key) return json({error:"Telegram integration is not configured."},503);
  const db=createClient(url,key,{auth:{persistSession:false}});
  try{
    const {data:jobs,error}=await db.from("telegram_publications").select("id,user_id,destination_id,content,media_url,media_type,scheduled_at,recurrence,recurrence_until").eq("status","queued").lte("scheduled_at",new Date().toISOString()).order("scheduled_at").limit(20);
    if(error) throw error;
    let sent=0,failed=0;
    for(const job of jobs??[]){
      const {data:claimed}=await db.from("telegram_publications").update({status:"processing"}).eq("id",job.id).eq("status","queued").select("id").maybeSingle();
      if(!claimed) continue;
      const {data:dest}=await db.from("telegram_destinations").select("chat_id,bot_can_post").eq("id",job.destination_id).eq("user_id",job.user_id).eq("status","connected").maybeSingle();
      try{
        if(!dest || !dest.bot_can_post) throw new Error("Destino desconectado ou sem permissão de publicação.");
        const method=job.media_type==="photo"?"sendPhoto":job.media_type==="video"?"sendVideo":"sendMessage";
        const payload:Record<string,unknown>={chat_id:dest.chat_id};
        if(job.media_type==="photo"||job.media_type==="video"){payload[job.media_type]=job.media_url;if(job.content)payload.caption=job.content;}
        else payload.text=job.content;
        const response=await fetch(`https://api.telegram.org/bot${token}/${method}`,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(payload)});
        const result=await response.json();
        if(!response.ok||!result.ok){
          if(Number(result.error_code)===429){
            const retryAfter=Math.max(1,Math.min(3600,Number(result.parameters?.retry_after)||30));
            await db.from("telegram_publications").update({status:"queued",scheduled_at:new Date(Date.now()+retryAfter*1000).toISOString(),error:`Limite do Telegram; nova tentativa em ${retryAfter}s.`}).eq("id",job.id);
            break;
          }
          throw new Error(String(result.description??"Telegram recusou a publicação."));
        }
        const messageId=String(result.result?.message_id??"");
        const {error:updateError}=await db.from("telegram_publications").update({status:"published",provider_message_id:messageId,published_at:new Date().toISOString(),error:null}).eq("id",job.id);
        if(updateError) throw updateError;
        if(job.recurrence && job.recurrence!=="none"){
          const next=new Date(job.scheduled_at);
          if(job.recurrence==="daily") next.setDate(next.getDate()+1);
          if(job.recurrence==="weekly") next.setDate(next.getDate()+7);
          if(job.recurrence==="monthly") next.setMonth(next.getMonth()+1);
          if(!job.recurrence_until || next <= new Date(job.recurrence_until)){
            const {error:repeatError}=await db.from("telegram_publications").insert({user_id:job.user_id,destination_id:job.destination_id,content:job.content,media_url:job.media_url,media_type:job.media_type,scheduled_at:next.toISOString(),status:"queued",recurrence:job.recurrence,recurrence_until:job.recurrence_until});
            if(repeatError) console.error("telegram recurrence:",repeatError);
          }
        }
        sent++;
      }catch(error){
        await db.from("telegram_publications").update({status:"failed",error:(error instanceof Error?error.message:"Falha no envio.").slice(0,500)}).eq("id",job.id);
        failed++;
      }
    }
    return json({processed:sent+failed,published:sent,failed});
  }catch(error){console.error("telegram-dispatch:",error);return json({error:"Dispatch failed"},500);}
});
