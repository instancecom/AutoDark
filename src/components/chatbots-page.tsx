import { useCallback, useEffect, useState } from "react";
import { Bot, Plus, Trash2, Copy, BookOpen, MessageSquare, Code2, RefreshCw, Pause, Play } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { WorkspaceShell } from "@/components/workspace-shell";
import type { WorkspaceData } from "@/lib/workspace";

type Chatbot = { id:string; name:string; public_key:string; welcome_message:string; primary_color:string; position:"left"|"right"; status:"draft"|"active"|"paused"; created_at:string };
type Knowledge = { id:string; chatbot_id:string; title:string; content:string; created_at:string };
type Tab = "bots"|"knowledge"|"conversations"|"install";
export function ChatbotsPage({data}:{data:WorkspaceData}){
  const [tab,setTab]=useState<Tab>("bots");
  const [bots,setBots]=useState<Chatbot[]>([]);
  const [knowledge,setKnowledge]=useState<Knowledge[]>([]);
  const [selected,setSelected]=useState("");
  const [loading,setLoading]=useState(true);
  const [saving,setSaving]=useState(false);
  const [name,setName]=useState("");
  const [welcome,setWelcome]=useState("Olá! Como posso ajudar?");
  const [color,setColor]=useState("#6d5dfc");
  const [position,setPosition]=useState<"left"|"right">("right");
  const [showCreate,setShowCreate]=useState(false);
  const [articleTitle,setArticleTitle]=useState("");
  const [articleContent,setArticleContent]=useState("");
  const activeBot=bots.find(b=>b.id===selected)??bots[0];
  const load=useCallback(async()=>{
    setLoading(true);
    const {data:rows,error}=await supabase.from("support_chatbots" as any).select("id,name,public_key,welcome_message,primary_color,position,status,created_at").order("created_at",{ascending:false});
    if(error)toast.error("Não foi possível carregar seus chatbots.");
    const list=(rows??[]) as Chatbot[];setBots(list);
    if(!selected&&list[0])setSelected(list[0].id);
    if(list.length){const {data:items,error:itemsError}=await supabase.from("support_chatbot_knowledge" as any).select("id,chatbot_id,title,content,created_at").order("created_at",{ascending:false});if(itemsError)toast.error("Não foi possível carregar a base de conhecimento.");setKnowledge((items??[]) as Knowledge[]);}
    else setKnowledge([]);
    setLoading(false);
  },[selected]);
  useEffect(()=>{void load();},[load]);
  async function createBot(){
    if(name.trim().length<2){toast.error("Dê um nome ao chatbot.");return;}
    setSaving(true);const {data:user}=await supabase.auth.getUser();
    const {data:row,error}=await supabase.from("support_chatbots" as any).insert({user_id:user.user?.id,name:name.trim(),welcome_message:welcome.trim()||"Olá! Como posso ajudar?",primary_color:color,position}).select("id").single();
    setSaving(false);if(error){toast.error("Não foi possível criar o chatbot.");return;}
    toast.success("Chatbot criado.");setName("");setShowCreate(false);setSelected(row.id);await load();
  }
  async function addKnowledge(){
    if(!activeBot){toast.error("Crie um chatbot primeiro.");return;}
    if(articleTitle.trim().length<1||articleContent.trim().length<10){toast.error("Informe um título e um conteúdo com pelo menos 10 caracteres.");return;}
    setSaving(true);const {data:user}=await supabase.auth.getUser();
    const {error}=await supabase.from("support_chatbot_knowledge" as any).insert({user_id:user.user?.id,chatbot_id:activeBot.id,title:articleTitle.trim(),content:articleContent.trim()});
    setSaving(false);if(error){toast.error("Não foi possível salvar esse conteúdo.");return;}
    toast.success("Conteúdo adicionado à base de conhecimento.");setArticleTitle("");setArticleContent("");await load();
  }
  async function deleteKnowledge(id:string){
    const {error}=await supabase.from("support_chatbot_knowledge" as any).delete().eq("id",id);
    if(error)toast.error("Não foi possível excluir.");else{toast.success("Conteúdo removido.");await load();}
  }
  async function toggleStatus(bot:Chatbot){
    const status=bot.status==="active"?"paused":"active";
    const {error}=await supabase.from("support_chatbots" as any).update({status,updated_at:new Date().toISOString()}).eq("id",bot.id);
    if(error)toast.error("Não foi possível atualizar o chatbot.");else{toast.success(status==="active"?"Chatbot ativado.":"Chatbot pausado.");await load();}
  }
  const installCode=activeBot?'<script src="https://autodarkia.lovable.app/chatbot.js" data-bot="'+activeBot.public_key+'" async><\/script>':"";
  async function copyCode(){if(!activeBot)return;await navigator.clipboard.writeText(installCode);toast.success("Código copiado.");}
  const tabs:{id:Tab;label:string;icon:any}[]=[{id:"bots",label:"Meus chatbots",icon:Bot},{id:"knowledge",label:"Base de conhecimento",icon:BookOpen},{id:"conversations",label:"Conversas",icon:MessageSquare},{id:"install",label:"Instalação no site",icon:Code2}];
  return <WorkspaceShell data={data}><div className="mx-auto max-w-6xl space-y-6">
    <header className="flex flex-wrap items-end justify-between gap-3"><div><span className="eyebrow">ATENDIMENTO</span><h1 className="mt-2 text-3xl font-bold">Chatbot</h1><p className="subtitle mt-2">Crie assistentes de suporte com IA para os sites dos seus clientes.</p></div><Button variant="outline" onClick={()=>void load()} disabled={loading}><RefreshCw size={16}/> Atualizar</Button></header>
    <nav className="flex flex-wrap gap-2">{tabs.map(t=><Button key={t.id} variant={tab===t.id?"default":"outline"} size="sm" onClick={()=>setTab(t.id)}><t.icon size={15}/>{t.label}</Button>)}</nav>
    {tab==="bots"&&<section className="space-y-4"><div className="flex items-center justify-between gap-3"><div><h2 className="text-xl font-semibold">Seus assistentes</h2><p className="subtitle">Cada chatbot pode atender um site diferente.</p></div><Button onClick={()=>setShowCreate(v=>!v)}><Plus size={16}/> Criar chatbot</Button></div>
      {showCreate&&<div className="rounded-xl border bg-card p-5 space-y-3"><h3 className="font-semibold">Novo chatbot</h3><label className="block space-y-1 text-sm">Nome do chatbot<Input value={name} onChange={e=>setName(e.target.value)} placeholder="Ex.: Suporte da minha loja"/></label><label className="block space-y-1 text-sm">Mensagem de boas-vindas<Textarea value={welcome} onChange={e=>setWelcome(e.target.value)}/></label><div className="grid gap-3 sm:grid-cols-2"><label className="space-y-1 text-sm block">Cor principal<input type="color" className="block h-11 w-full rounded border bg-background p-1" value={color} onChange={e=>setColor(e.target.value)}/></label><label className="space-y-1 text-sm block">Posição<select className="w-full rounded-lg border bg-background p-3" value={position} onChange={e=>setPosition(e.target.value as "left"|"right")}><option value="right">Canto direito</option><option value="left">Canto esquerdo</option></select></label></div><div className="flex justify-end gap-2"><Button variant="outline" onClick={()=>setShowCreate(false)}>Cancelar</Button><Button onClick={()=>void createBot()} disabled={saving}>Criar chatbot</Button></div></div>}
      {loading?<p className="py-8 text-center text-muted-foreground">Carregando…</p>:bots.length===0?<div className="rounded-xl border border-dashed p-10 text-center"><Bot className="mx-auto mb-3"/><strong>Você ainda não criou um chatbot</strong><p className="subtitle mt-1">Crie seu primeiro assistente e configure o conhecimento que ele usará para responder.</p></div>:<div className="grid gap-3 md:grid-cols-2">{bots.map(bot=><article key={bot.id} className={`rounded-xl border bg-card p-4 space-y-3 ${selected===bot.id?"border-primary":""}`}><button className="w-full text-left" onClick={()=>setSelected(bot.id)}><div className="flex items-center gap-3"><span className="rounded-lg p-3" style={{background:bot.primary_color+"22",color:bot.primary_color}}><Bot/></span><div className="min-w-0 flex-1"><strong className="block truncate">{bot.name}</strong><span className="text-xs text-muted-foreground">{bot.status==="active"?"Ativo":bot.status==="paused"?"Pausado":"Rascunho"}</span></div></div></button><div className="flex justify-end"><Button size="sm" variant="outline" onClick={()=>void toggleStatus(bot)}>{bot.status==="active"?<><Pause size={14}/> Pausar</>:<><Play size={14}/> Ativar</>}</Button></div></article>)}</div>}
    </section>}
    {tab==="knowledge"&&<section className="space-y-4"><div><h2 className="text-xl font-semibold">Base de conhecimento</h2><p className="subtitle">Cadastre respostas, informações da empresa, políticas e perguntas frequentes.</p></div>{!activeBot?<p className="rounded-xl border border-dashed p-8 text-center text-muted-foreground">Crie um chatbot primeiro.</p>:<><div className="rounded-xl border bg-card p-4 space-y-3"><label className="block space-y-1 text-sm">Chatbot<select className="w-full rounded-lg border bg-background p-3" value={activeBot.id} onChange={e=>setSelected(e.target.value)}>{bots.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label><label className="block space-y-1 text-sm">Título<Input value={articleTitle} onChange={e=>setArticleTitle(e.target.value)} placeholder="Ex.: Prazo de entrega"/></label><label className="block space-y-1 text-sm">Informação para o chatbot<Textarea rows={6} value={articleContent} onChange={e=>setArticleContent(e.target.value)} placeholder="Descreva a informação com clareza…"/></label><div className="flex justify-end"><Button onClick={()=>void addKnowledge()} disabled={saving}>Adicionar conteúdo</Button></div></div><div className="space-y-2">{knowledge.filter(k=>k.chatbot_id===activeBot.id).map(k=><article key={k.id} className="flex items-start gap-3 rounded-xl border bg-card p-4"><div className="min-w-0 flex-1"><strong>{k.title}</strong><p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">{k.content}</p></div><Button size="icon" variant="ghost" onClick={()=>void deleteKnowledge(k.id)} aria-label="Excluir conteúdo"><Trash2 size={16}/></Button></article>)}</div></>}</section>}
    {tab==="conversations"&&<section className="rounded-xl border border-dashed p-10 text-center"><MessageSquare className="mx-auto mb-3"/><strong>Histórico de conversas</strong><p className="subtitle mt-1">As conversas aparecerão aqui quando o atendimento público estiver conectado.</p></section>}
    {tab==="install"&&<section className="rounded-xl border bg-card p-5 space-y-4"><div><h2 className="text-xl font-semibold">Instale no seu site</h2><p className="subtitle">Selecione um chatbot para gerar o código de instalação.</p></div>{!activeBot?<p className="text-sm text-muted-foreground">Crie um chatbot primeiro.</p>:<><label className="block space-y-1 text-sm">Chatbot<select className="w-full rounded-lg border bg-background p-3" value={activeBot.id} onChange={e=>setSelected(e.target.value)}>{bots.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label><pre className="overflow-x-auto rounded-lg bg-muted p-4 text-xs">{installCode}</pre><Button onClick={()=>void copyCode()}><Copy size={15}/> Copiar código</Button><p className="text-sm text-amber-600">A instalação e o atendimento no site serão ativados quando o componente público e a conexão segura com a IA forem concluídos. Este código ainda não deve ser instalado.</p></>}</section>}
  </div></WorkspaceShell>;
}
