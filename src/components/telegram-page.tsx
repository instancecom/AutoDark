import { useCallback, useEffect, useState } from "react";
import { Bot, Copy, Plus, Send, Trash2, Users, Clock3, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { WorkspaceShell } from "@/components/workspace-shell";
import type { WorkspaceData } from "@/lib/workspace";

type Destination = { id:string; title:string; chat_type:string; username:string|null; category:string|null; status:string; bot_can_post:boolean };
type Publication = { id:string; content:string; status:string; scheduled_at:string; error:string|null; destination_id:string };
export function TelegramPage({data}:{data:WorkspaceData}){
  const [destinations,setDestinations]=useState<Destination[]>([]);
  const [publications,setPublications]=useState<Publication[]>([]);
  const [loading,setLoading]=useState(true);
  const [code,setCode]=useState("");
  const [botUsername,setBotUsername]=useState("");
  const [creatingCode,setCreatingCode]=useState(false);
  const [selected,setSelected]=useState<string[]>([]);
  const [categoryDrafts,setCategoryDrafts]=useState<Record<string,string>>({});
  const [content,setContent]=useState("");
  const [mediaUrl,setMediaUrl]=useState("");
  const [mediaType,setMediaType]=useState<"photo"|"video">("photo");
  const [scheduledAt,setScheduledAt]=useState("");
  const [publishing,setPublishing]=useState(false);
  const load=useCallback(async()=>{
    setLoading(true);
    const [d,p]=await Promise.all([
      supabase.from("telegram_destinations" as any).select("id,title,chat_type,username,category,status,bot_can_post").order("created_at",{ascending:false}),
      supabase.from("telegram_publications" as any).select("id,content,status,scheduled_at,error,destination_id").order("created_at",{ascending:false}).limit(30),
    ]);
    if(d.error) toast.error("Não foi possível carregar os destinos Telegram.");
    else setDestinations((d.data??[]) as Destination[]);
    if(p.error) toast.error("Não foi possível carregar o histórico Telegram.");
    else setPublications((p.data??[]) as Publication[]);
    setLoading(false);
  },[]);
  useEffect(()=>{void load();},[load]);
  async function generateCode(){
    setCreatingCode(true);
    try{
      const {data,error}=await supabase.functions.invoke("telegram-api",{body:{action:"create_code"}});
      if(error||!data?.code) throw error??new Error(data?.error??"Não foi possível gerar o código.");
      setCode(data.code);
      setBotUsername(data.bot_username ?? "");
      toast.success("Código criado. Ele expira em 10 minutos.");
    }catch(e){toast.error(e instanceof Error?e.message:"Falha ao gerar código.");}
    finally{setCreatingCode(false);}
  }
  async function copyCode(){
    await navigator.clipboard.writeText(command);
    toast.success("Comando copiado.");
  }
  async function saveCategory(id:string){
    const category=(categoryDrafts[id] ?? destinations.find(d=>d.id===id)?.category ?? "").trim().slice(0,60);
    const {error}=await supabase.from("telegram_destinations" as any).update({category:category||null}).eq("id",id);
    if(error) toast.error("Não foi possível salvar a categoria.");
    else {toast.success("Categoria atualizada.");await load();}
  }
  async function removeDestination(id:string){
    const {error}=await supabase.from("telegram_destinations" as any).delete().eq("id",id);
    if(error) toast.error("Não foi possível remover o destino.");
    else {toast.success("Destino removido.");setSelected(v=>v.filter(x=>x!==id));await load();}
  }
  async function publish(){
    setPublishing(true);
    try{
      const payload={action:"publish",destination_ids:selected,content,media_url:mediaUrl||null,media_type:mediaUrl?mediaType:null,scheduled_at:scheduledAt?new Date(scheduledAt).toISOString():new Date().toISOString()};
      const {data,error}=await supabase.functions.invoke("telegram-api",{body:payload});
      if(error||!data?.queued) throw error??new Error(data?.error??"Não foi possível agendar.");
      toast.success(data.queued===1?"Publicação adicionada à fila.":`${data.queued} publicações adicionadas à fila.`);
      setContent("");setMediaUrl("");setScheduledAt("");await load();
    }catch(e){toast.error(e instanceof Error?e.message:"Falha ao criar publicação.");}
    finally{setPublishing(false);}
  }
  async function cancelPublication(id:string){
    const {error}=await supabase.from("telegram_publications" as any).update({status:"cancelled"}).eq("id",id).eq("status","queued");
    if(error) toast.error("Não foi possível cancelar o agendamento.");
    else {toast.success("Publicação agendada cancelada.");await load();}
  }
  const command = botUsername ? `/connect@${botUsername} ${code}` : `/connect ${code}`;
  const titleFor=(id:string)=>destinations.find(d=>d.id===id)?.title??"Destino removido";
  return <WorkspaceShell data={data}><div className="mx-auto max-w-6xl space-y-8">
    <header className="flex flex-wrap items-end justify-between gap-4"><div><span className="eyebrow">DISTRIBUIÇÃO</span><h1 className="text-3xl font-bold mt-2">Telegram</h1><p className="subtitle mt-2">Conecte vários grupos e canais e gerencie tudo pelo AutoDark.</p></div><Button variant="outline" onClick={()=>void load()} disabled={loading}><RefreshCw size={16}/> Atualizar</Button></header>
    <section className="rounded-xl border border-border p-5 space-y-4">
      <div className="flex items-center gap-3"><div className="rounded-lg bg-primary/10 p-3 text-primary"><Bot size={24}/></div><div><h2 className="font-semibold text-lg">Conecte um grupo ou canal</h2><p className="subtitle">O mesmo bot oficial do AutoDark poderá atender todos os seus destinos.</p></div></div>
      <ol className="list-decimal pl-5 space-y-2 text-sm text-muted-foreground"><li>Gere um código temporário abaixo.</li><li>Adicione o bot oficial do AutoDark ao grupo ou canal e dê permissão para publicar mensagens.</li><li>Envie o comando gerado no grupo ou como publicação no canal. Em grupos, use o comando endereçado ao bot que aparece abaixo.</li></ol>
      <div className="flex flex-wrap items-center gap-3"><Button onClick={()=>void generateCode()} disabled={creatingCode}><Plus size={16}/>{creatingCode?"Gerando…":"Gerar código de conexão"}</Button>{code&&<div className="flex items-center gap-2 rounded-lg border border-border px-3 py-2"><code className="font-mono font-semibold">{command}</code><Button variant="ghost" size="icon" aria-label="Copiar comando" onClick={()=>void copyCode()}><Copy size={16}/></Button></div>}</div>
      <p className="text-xs text-muted-foreground">O código é válido por 10 minutos e só pode ser utilizado uma vez. A configuração do bot e das credenciais será feita na etapa final.</p>
    </section>
    <section className="space-y-4"><div className="flex items-center justify-between"><div><h2 className="text-xl font-semibold">Meus grupos e canais</h2><p className="subtitle">Cada destino pode ter suas próprias publicações.</p></div><span className="text-sm text-muted-foreground">{destinations.filter(d=>d.status==="connected"&&d.bot_can_post).length} aptos a publicar</span></div>
      {loading?<p className="subtitle">Carregando destinos…</p>:destinations.length===0?<div className="rounded-xl border border-dashed border-border p-8 text-center"><Users className="mx-auto mb-3 text-muted-foreground"/><strong>Nenhum grupo ou canal conectado</strong><p className="subtitle mt-1">Gere um código e vincule seu primeiro destino.</p></div>:<div className="grid gap-3 md:grid-cols-2">{destinations.map(d=><article key={d.id} className="rounded-xl border border-border p-4 flex items-center gap-3"><div className="rounded-lg bg-muted p-3"><Users size={20}/></div><div className="min-w-0 flex-1"><strong className="block truncate">{d.title}</strong><p className="text-xs text-muted-foreground">{d.chat_type} {d.username? "· @"+d.username:""}</p><div className="mt-2 flex gap-2"><input className="min-w-0 flex-1 rounded-md border border-input bg-background px-2 py-1 text-xs" maxLength={60} value={categoryDrafts[d.id] ?? d.category ?? ""} onChange={e=>setCategoryDrafts(v=>({...v,[d.id]:e.target.value}))} placeholder="Categoria: memes, achadinhos…"/><Button size="sm" variant="outline" onClick={()=>void saveCategory(d.id)}>Salvar</Button></div></div><span className={`text-xs ${d.status==="connected"&&d.bot_can_post?"text-emerald-600":"text-amber-600"}`}>{d.status!=="connected"?"Desconectado":d.bot_can_post?"Conectado":"Sem permissão"}</span><Button variant="ghost" size="icon" aria-label={`Remover ${d.title}`} onClick={()=>void removeDestination(d.id)}><Trash2 size={16}/></Button></article>)}</div>}
    </section>
    <section className="rounded-xl border border-border p-5 space-y-4"><div><h2 className="text-xl font-semibold">Nova publicação</h2><p className="subtitle">Envie para um ou vários destinos, agora ou em um horário programado.</p></div>
      <div className="grid gap-2 sm:grid-cols-2">{destinations.map(d=><label key={d.id} className="flex items-center gap-2 rounded-lg border border-border p-3 text-sm"><input type="checkbox" checked={selected.includes(d.id)} disabled={d.status!=="connected"||!d.bot_can_post} onChange={e=>setSelected(v=>e.target.checked?[...v,d.id]:v.filter(x=>x!==d.id))}/><span className="truncate">{d.title}</span></label>)}</div>
      <label className="block space-y-1 text-sm"><span>Mensagem</span><textarea className="min-h-28 w-full rounded-lg border border-input bg-background p-3" maxLength={4096} value={content} onChange={e=>setContent(e.target.value)} placeholder="Escreva a mensagem para seus grupos e canais…"/></label>
      <div className="grid gap-3 md:grid-cols-2"><label className="block space-y-1 text-sm"><span>URL da imagem ou vídeo (opcional)</span><input className="w-full rounded-lg border border-input bg-background p-3" type="url" value={mediaUrl} onChange={e=>setMediaUrl(e.target.value)} placeholder="https://…"/></label><label className="block space-y-1 text-sm"><span>Tipo de mídia</span><select className="w-full rounded-lg border border-input bg-background p-3" value={mediaType} onChange={e=>setMediaType(e.target.value as "photo"|"video")}><option value="photo">Imagem</option><option value="video">Vídeo</option></select></label></div>
      <label className="block max-w-sm space-y-1 text-sm"><span>Agendar para (opcional)</span><input className="w-full rounded-lg border border-input bg-background p-3" type="datetime-local" value={scheduledAt} onChange={e=>setScheduledAt(e.target.value)}/></label>
      <div className="flex flex-wrap items-center justify-between gap-3"><span className="text-xs text-muted-foreground">Sem data, a publicação entra na fila para envio imediato pelo serviço de distribuição.</span><Button onClick={()=>void publish()} disabled={publishing||!selected.length||(!content.trim()&&!mediaUrl)}><Send size={16}/>{publishing?"Enviando…":"Adicionar à fila"}</Button></div>
    </section>
    <section className="space-y-3"><div><h2 className="text-xl font-semibold">Agendamentos e histórico</h2><p className="subtitle">Veja o que está programado, acompanhe os envios e cancele publicações que ainda estão na fila.</p><p className="mt-1 text-xs text-muted-foreground">{publications.filter(p=>p.status==="queued").length} publicação(ões) aguardando envio.</p></div>
      {publications.length===0?<p className="subtitle">Ainda não há publicações.</p>:<div className="overflow-x-auto rounded-xl border border-border"><table className="w-full text-sm"><thead><tr className="border-b border-border text-left"><th className="p-3">Destino</th><th className="p-3">Mensagem</th><th className="p-3">Agendado</th><th className="p-3">Status</th><th className="p-3">Ação</th></tr></thead><tbody>{publications.map(p=><tr key={p.id} className="border-b border-border last:border-0"><td className="p-3">{titleFor(p.destination_id)}</td><td className="p-3 max-w-xs truncate">{p.content||"Mídia"}</td><td className="p-3 whitespace-nowrap">{new Date(p.scheduled_at).toLocaleString("pt-BR")}</td><td className="p-3"><span className="capitalize">{p.status==="queued"?"Na fila":p.status==="published"?"Publicado":p.status==="failed"?"Falhou":p.status}</span>{p.error&&<p className="text-xs text-destructive">{p.error}</p>}</td><td className="p-3">{p.status==="queued"?<Button size="sm" variant="outline" onClick={()=>void cancelPublication(p.id)}>Cancelar</Button>:<span className="text-xs text-muted-foreground">—</span>}</td></tr>)}</tbody></table></div>}
    </section>
    <div className="flex items-center gap-2 text-xs text-muted-foreground"><Clock3 size={14}/> Agendamentos dependem da ativação do disparador automático na etapa de configuração final.</div>
  </div></WorkspaceShell>;
}

