import { useCallback, useEffect, useState } from "react";
import { Copy, Plus, Send, Trash2, Users, Clock3, RefreshCw, CalendarClock } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { WorkspaceShell } from "@/components/workspace-shell";
import type { WorkspaceData } from "@/lib/workspace";

type Destination = { id:string; title:string; chat_id:string; chat_type:string; username:string|null; category:string|null; status:string; bot_can_post:boolean };
type Publication = { id:string; content:string; media_url:string|null; media_type:string|null; status:string; scheduled_at:string; error:string|null; destination_id:string; recurrence?: "none"|"daily"|"weekly"|"monthly"; recurrence_until?: string|null };
export function TelegramPage({data}:{data:WorkspaceData}){
  const [destinations,setDestinations]=useState<Destination[]>([]);
  const [publications,setPublications]=useState<Publication[]>([]);
  const [loading,setLoading]=useState(true);
  const [selected,setSelected]=useState<string[]>([]);
  const [categoryDrafts,setCategoryDrafts]=useState<Record<string,string>>({});
  const [content,setContent]=useState("");
  const [mediaUrl,setMediaUrl]=useState("");
  const [mediaType,setMediaType]=useState<"photo"|"video">("photo");
  const [scheduledAt,setScheduledAt]=useState("");
  const [recurrence,setRecurrence]=useState<"none"|"daily"|"weekly"|"monthly">("none");
  const [recurrenceUntil,setRecurrenceUntil]=useState("");
  const [templates,setTemplates]=useState<Array<{id:string;title:string;body:string}>>([]);
  const [saving,setSaving]=useState(false);
  const [showDestinationForm,setShowDestinationForm]=useState(false);
  const [destinationTitle,setDestinationTitle]=useState("");
  const [destinationId,setDestinationId]=useState("");
  const [destinationType,setDestinationType]=useState<"group"|"supergroup"|"channel">("group");
  const [destinationCategory,setDestinationCategory]=useState("");
  const [destinationUsername,setDestinationUsername]=useState("");
  const paidActive = (data.profile as any)?.plan === "complete" && ["active", "trialing"].includes((data.profile as any)?.subscription_status ?? "");
  const hasFullAccess = data.isAdmin || paidActive;
  const queuedCount = publications.filter((publication) => publication.status === "queued" || publication.status === "processing").length;
  const destinationLimitReached = !hasFullAccess && destinations.length >= 1;
  const queueLimitReached = !hasFullAccess && queuedCount >= 10;
  const load=useCallback(async()=>{
    setLoading(true);
    const [d,p]=await Promise.all([
      supabase.from("telegram_destinations" as any).select("id,title,chat_id,chat_type,username,category,status,bot_can_post").order("created_at",{ascending:false}),
      supabase.from("telegram_publications" as any).select("id,content,media_url,media_type,status,scheduled_at,error,destination_id,recurrence,recurrence_until").order("created_at",{ascending:false}).limit(50),
    ]);
    if(d.error) toast.error("Não foi possível carregar os destinos Telegram.");
    else setDestinations((d.data??[]) as Destination[]);
    if(p.error) toast.error("Não foi possível carregar o histórico Telegram.");
    else setPublications((p.data??[]) as Publication[]);
    setLoading(false);
  },[]);
  useEffect(()=>{void load(); void supabase.from("content_snippets" as any).select("id,title,body").eq("kind","telegram_template").order("title").then(({data})=>setTemplates((data??[]) as typeof templates));},[load]);
  async function addDestination(){
    const title=destinationTitle.trim();
    const chatId=destinationId.trim();
    if(!title||!chatId){toast.error("Informe o nome e o identificador do grupo ou canal.");return;}
    const {data:userData}=await supabase.auth.getUser();
    if(!userData.user){toast.error("Faça login novamente para continuar.");return;}
    const normalizedId=chatId.startsWith("@")?chatId:chatId;
    const {error}=await supabase.from("telegram_destinations" as any).insert({
      user_id:userData.user.id,title,chat_id:normalizedId,chat_type:destinationType,
      username:destinationUsername.trim().replace(/^@/,"")||null,
      category:destinationCategory.trim()||null,status:"disconnected",bot_can_post:false,
    });
    if(error){toast.error(error.message.includes("duplicate")?"Esse identificador já está cadastrado.":"Não foi possível cadastrar o destino.");return;}
    toast.success("Destino adicionado à sua lista.");
    setDestinationTitle("");setDestinationId("");setDestinationUsername("");setDestinationCategory("");setShowDestinationForm(false);
    await load();
  }
  async function saveCategory(id:string){
    const category=(categoryDrafts[id]??destinations.find(d=>d.id===id)?.category??"").trim().slice(0,60);
    const {error}=await supabase.from("telegram_destinations" as any).update({category:category||null}).eq("id",id);
    if(error) toast.error("Não foi possível salvar a categoria.");
    else {toast.success("Categoria atualizada.");await load();}
  }
  async function removeDestination(id:string){
    const {error}=await supabase.from("telegram_destinations" as any).delete().eq("id",id);
    if(error) toast.error("Não foi possível remover o destino.");
    else {toast.success("Destino removido.");setSelected(v=>v.filter(x=>x!==id));await load();}
  }
  async function savePublication(){
    if(!selected.length){toast.error("Selecione pelo menos um destino.");return;}
    if(!content.trim()&&!mediaUrl.trim()){toast.error("Adicione uma mensagem ou URL de mídia.");return;}
    if(mediaUrl.trim()&&!/^https:\/\//i.test(mediaUrl.trim())){toast.error("A URL da mídia precisa começar com https://.");return;}
    const when=scheduledAt?new Date(scheduledAt):new Date();
    if(Number.isNaN(when.getTime())||when.getTime()<Date.now()-60000){toast.error("Escolha um horário futuro.");return;}
    setSaving(true);
    try{
      const {data:userData}=await supabase.auth.getUser();
      if(!userData.user) throw new Error("Faça login novamente para continuar.");
      const rows=selected.map(destination_id=>({
        user_id:userData.user!.id,destination_id,content:content.trim(),media_url:mediaUrl.trim()||null,
        media_type:mediaUrl.trim()?mediaType:null,scheduled_at:when.toISOString(),status:"queued",recurrence,recurrence_until:recurrenceUntil?new Date(recurrenceUntil+"T23:59:59").toISOString():null,
      }));
      const {error}=await supabase.from("telegram_publications" as any).insert(rows);
      if(error) throw new Error("Não foi possível salvar. Verifique se a atualização de permissões do modo manual foi aplicada no Lovable Cloud.");
      toast.success(rows.length===1?"Publicação salva.":`${rows.length} publicações salvas, uma por destino.`);
      setContent("");setMediaUrl("");setScheduledAt("");setRecurrence("none");setRecurrenceUntil("");setSelected([]);
      await load();
    }catch(e){toast.error(e instanceof Error?e.message:"Falha ao salvar publicação.");}
    finally{setSaving(false);}
  }
  async function copyPublication(p:Publication){
    const destination=destinations.find(d=>d.id===p.destination_id);
    const text=[p.content,p.media_url].filter(Boolean).join("\n\n");
    await navigator.clipboard.writeText(text);
    toast.success(`Conteúdo copiado para ${destination?.title??"o destino"}.`);
  }
  async function duplicatePublication(p:Publication){const date=window.prompt("Informe a nova data e hora (AAAA-MM-DDTHH:mm):",new Date(Date.now()+86400000).toISOString().slice(0,16));if(!date)return;const when=new Date(date);if(Number.isNaN(when.getTime())||when.getTime()<=Date.now()){toast.error("Escolha uma data futura válida.");return;}const {data:userData}=await supabase.auth.getUser();if(!userData.user)return;const {error}=await supabase.from("telegram_publications" as any).insert({user_id:userData.user.id,destination_id:p.destination_id,content:p.content,media_url:p.media_url,media_type:p.media_type,scheduled_at:when.toISOString(),status:"queued",recurrence:p.recurrence??"none",recurrence_until:p.recurrence_until??null});if(error)toast.error("Não foi possível duplicar.");else{toast.success("Agendamento duplicado.");await load();}}
  async function cancelPublication(id:string){
    const {error}=await supabase.from("telegram_publications" as any).update({status:"cancelled"}).eq("id",id).eq("status","queued");
    if(error) toast.error("Não foi possível cancelar o agendamento.");
    else {toast.success("Agendamento cancelado.");await load();}
  }
  const titleFor=(id:string)=>destinations.find(d=>d.id===id)?.title??"Destino removido";
  return <WorkspaceShell data={data}><div className="mx-auto max-w-6xl space-y-8">
    <header className="flex flex-wrap items-end justify-between gap-4"><div><span className="eyebrow">DISTRIBUIÇÃO</span><h1 className="text-3xl font-bold mt-2">Telegram</h1><p className="subtitle mt-2">Organize seus grupos, prepare conteúdos e controle seus agendamentos.</p></div><Button variant="outline" onClick={()=>void load()} disabled={loading}><RefreshCw size={16}/> Atualizar</Button></header>
    <section className="rounded-xl border border-border p-5 space-y-3">
      <div className="flex items-center gap-3"><div className="rounded-lg bg-primary/10 p-3 text-primary"><CalendarClock size={24}/></div><div><h2 className="font-semibold text-lg">Publicação automática pelo bot</h2><p className="subtitle">Agende mensagens para grupos e canais. Com o bot conectado e o agendador ativado, o AutoDark fará os disparos nos horários definidos.</p></div></div>
      <p className="text-xs text-muted-foreground">A automação depende da ativação do bot e do agendador do backend. Destinos não conectados permanecem pendentes de configuração.</p>
    </section>
    <section className="space-y-4"><div className="flex items-center justify-between gap-3"><div><h2 className="text-xl font-semibold">Meus grupos e canais</h2><p className="subtitle">Cadastre vários destinos e organize por categoria: Achadinhos, Memes, Curiosidades etc.</p></div><Button onClick={()=>setShowDestinationForm(v=>!v)} disabled={destinationLimitReached}><Plus size={16}/> Adicionar destino</Button></div>
      {!hasFullAccess && <p className="text-xs text-muted-foreground">Plano Free: 1 destino Telegram e até 10 publicações aguardando ação. O Completo libera destinos e fila ilimitados.</p>}
      {destinationLimitReached && <p className="text-xs text-amber-600">Limite do plano Free atingido. Faça upgrade para cadastrar mais destinos.</p>}
      {showDestinationForm&&<div className="rounded-xl border border-border p-4 grid gap-3 md:grid-cols-2">
        <label className="space-y-1 text-sm"><span>Nome para identificar</span><input className="w-full rounded-lg border border-input bg-background p-3" value={destinationTitle} onChange={e=>setDestinationTitle(e.target.value)} placeholder="Achadinhos do dia"/></label>
        <label className="space-y-1 text-sm"><span>Identificador do Telegram</span><input className="w-full rounded-lg border border-input bg-background p-3" value={destinationId} onChange={e=>setDestinationId(e.target.value)} placeholder="@canal ou ID numérico do grupo"/></label>
        <label className="space-y-1 text-sm"><span>Tipo</span><select className="w-full rounded-lg border border-input bg-background p-3" value={destinationType} onChange={e=>setDestinationType(e.target.value as typeof destinationType)}><option value="group">Grupo</option><option value="supergroup">Supergrupo</option><option value="channel">Canal</option></select></label>
        <label className="space-y-1 text-sm"><span>Usuário público (opcional)</span><input className="w-full rounded-lg border border-input bg-background p-3" value={destinationUsername} onChange={e=>setDestinationUsername(e.target.value)} placeholder="@meucanal"/></label>
        <label className="space-y-1 text-sm md:col-span-2"><span>Categoria (opcional)</span><input className="w-full rounded-lg border border-input bg-background p-3" value={destinationCategory} onChange={e=>setDestinationCategory(e.target.value)} placeholder="Achadinhos, memes, curiosidades…"/></label>
        <div className="md:col-span-2 flex justify-end gap-2"><Button variant="outline" onClick={()=>setShowDestinationForm(false)}>Fechar</Button><Button onClick={()=>void addDestination()}>Salvar destino</Button></div>
      </div>}
      {loading?<p className="subtitle">Carregando destinos…</p>:destinations.length===0?<div className="rounded-xl border border-dashed border-border p-8 text-center"><Users className="mx-auto mb-3 text-muted-foreground"/><strong>Nenhum destino cadastrado</strong><p className="subtitle mt-1">Adicione seu primeiro grupo ou canal para começar a organizar as publicações.</p></div>:<div className="grid gap-3 md:grid-cols-2">{destinations.map(d=><article key={d.id} className="rounded-xl border border-border p-4 flex items-center gap-3"><div className="rounded-lg bg-muted p-3"><Users size={20}/></div><div className="min-w-0 flex-1"><strong className="block truncate">{d.title}</strong><p className="text-xs text-muted-foreground">{d.chat_type} · {d.chat_id}</p><div className="mt-2 flex gap-2"><input className="min-w-0 flex-1 rounded-md border border-input bg-background px-2 py-1 text-xs" maxLength={60} value={categoryDrafts[d.id]??d.category??""} onChange={e=>setCategoryDrafts(v=>({...v,[d.id]:e.target.value}))} placeholder="Categoria"/><Button size="sm" variant="outline" onClick={()=>void saveCategory(d.id)}>Salvar</Button></div><p className="mt-2 text-xs text-amber-600">Aguardando conexão e permissão do bot</p></div><Button variant="ghost" size="icon" aria-label={`Remover ${d.title}`} onClick={()=>void removeDestination(d.id)}><Trash2 size={16}/></Button></article>)}</div>}
    </section>
    <section className="rounded-xl border border-border p-5 space-y-4"><div><h2 className="text-xl font-semibold">Preparar publicação</h2><p className="subtitle">Crie um conteúdo e gere uma cópia para cada destino selecionado.</p></div>
      <div className="grid gap-2 sm:grid-cols-2">{destinations.map(d=><label key={d.id} className="flex items-center gap-2 rounded-lg border border-border p-3 text-sm"><input type="checkbox" checked={selected.includes(d.id)} onChange={e=>setSelected(v=>e.target.checked?[...v,d.id]:v.filter(x=>x!==d.id))}/><span className="truncate">{d.title}</span><span className="ml-auto text-xs text-muted-foreground">{d.category||"Sem categoria"}</span></label>)}</div>
      {templates.length>0&&<label className="block space-y-1 text-sm"><span>Usar modelo salvo</span><select className="w-full rounded-lg border border-input bg-background p-3" defaultValue="" onChange={e=>{const item=templates.find(x=>x.id===e.target.value);if(item)setContent(item.body);}}><option value="">Escolher modelo…</option>{templates.map(x=><option key={x.id} value={x.id}>{x.title}</option>)}</select></label>}<label className="block space-y-1 text-sm"><span>Mensagem</span><textarea className="min-h-28 w-full rounded-lg border border-input bg-background p-3" maxLength={4096} value={content} onChange={e=>setContent(e.target.value)} placeholder="Escreva a mensagem para seus grupos e canais…"/></label>
      <div className="grid gap-3 md:grid-cols-2"><label className="block space-y-1 text-sm"><span>URL pública da imagem ou vídeo (opcional)</span><input className="w-full rounded-lg border border-input bg-background p-3" type="url" value={mediaUrl} onChange={e=>setMediaUrl(e.target.value)} placeholder="https://…"/></label><label className="block space-y-1 text-sm"><span>Tipo de mídia</span><select className="w-full rounded-lg border border-input bg-background p-3" value={mediaType} onChange={e=>setMediaType(e.target.value as "photo"|"video")}><option value="photo">Imagem</option><option value="video">Vídeo</option></select></label></div>
      <div className="grid gap-3 md:grid-cols-3"><label className="block space-y-1 text-sm"><span>Data e horário</span><input className="w-full rounded-lg border border-input bg-background p-3" type="datetime-local" value={scheduledAt} onChange={e=>setScheduledAt(e.target.value)}/></label><label className="block space-y-1 text-sm"><span>Repetição</span><select className="w-full rounded-lg border border-input bg-background p-3" value={recurrence} onChange={e=>setRecurrence(e.target.value as typeof recurrence)}><option value="none">Não repetir</option><option value="daily">Todos os dias</option><option value="weekly">Toda semana</option><option value="monthly">Todo mês</option></select></label><label className="block space-y-1 text-sm"><span>Repetir até (opcional)</span><input className="w-full rounded-lg border border-input bg-background p-3" type="date" value={recurrenceUntil} onChange={e=>setRecurrenceUntil(e.target.value)}/></label></div>
      <div className="flex flex-wrap items-center justify-between gap-3"><span className="text-xs text-muted-foreground">O disparo automático depende do bot conectado e do agendador ativo. Agendamentos podem ser recorrentes.</span>{queueLimitReached && <p className="text-xs text-amber-600">Você atingiu o limite de 10 publicações pendentes do plano Free. Faça upgrade para continuar.</p>}
      <Button onClick={()=>void savePublication()} disabled={saving||queueLimitReached||(!hasFullAccess && queuedCount + selected.length > 10)||!selected.length||(!content.trim()&&!mediaUrl.trim())}><Send size={16}/>{saving?"Salvando…":"Salvar publicação"}</Button></div>
    </section>
    <section className="space-y-3"><div><h2 className="text-xl font-semibold">Agendamentos e histórico</h2><p className="subtitle">Conteúdos salvos por destino. Acompanhe o envio, duplique conteúdos e cancele agendamentos pendentes.</p><p className="mt-1 text-xs text-muted-foreground">{publications.filter(p=>p.status==="queued").length} publicação(ões) aguardando envio automático.</p></div>
      {publications.length===0?<p className="subtitle">Ainda não há publicações salvas.</p>:<div className="overflow-x-auto rounded-xl border border-border"><table className="w-full text-sm"><thead><tr className="border-b border-border text-left"><th className="p-3">Destino</th><th className="p-3">Conteúdo</th><th className="p-3">Data desejada</th><th className="p-3">Status</th><th className="p-3">Ações</th></tr></thead><tbody>{publications.map(p=><tr key={p.id} className="border-b border-border last:border-0"><td className="p-3">{titleFor(p.destination_id)}</td><td className="p-3 max-w-xs truncate">{p.content|| (p.media_type==="video"?"Vídeo":"Imagem")}</td><td className="p-3 whitespace-nowrap">{new Date(p.scheduled_at).toLocaleString("pt-BR")}{p.recurrence&&p.recurrence!=="none"&&<span className="block text-xs text-muted-foreground">{p.recurrence==="daily"?"Repete diariamente":p.recurrence==="weekly"?"Repete semanalmente":"Repete mensalmente"}{p.recurrence_until?` até ${new Date(p.recurrence_until).toLocaleDateString("pt-BR")}`:" · sem data final"}</span>}</td><td className="p-3"><span className="capitalize">{p.status==="queued"?"Pronto para publicar":p.status==="published"?"Publicado":p.status==="failed"?"Falhou":p.status==="cancelled"?"Cancelado":p.status}</span></td><td className="p-3"><div className="flex gap-1"><Button size="sm" variant="outline" onClick={()=>void duplicatePublication(p)}>Duplicar</Button>{p.status==="queued"&&<><Button size="sm" variant="outline" onClick={()=>void copyPublication(p)}><Copy size={14}/> Copiar</Button><Button size="sm" variant="ghost" onClick={()=>void cancelPublication(p.id)} aria-label="Cancelar publicação"><Trash2 size={14}/></Button></>}</div></td></tr>)}</tbody></table></div>}
    </section>
    <div className="flex items-center gap-2 text-xs text-muted-foreground"><Clock3 size={14}/> O envio automático será executado pelo backend após a ativação do bot e do agendador.</div>
  </div></WorkspaceShell>;
}
