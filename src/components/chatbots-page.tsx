import { useCallback, useEffect, useState } from "react";
import { Bot, Plus, Trash2, BookOpen, MessageSquare, Code2, RefreshCw } from "lucide-react";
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
  const [domains,setDomains]=useState("");
  const [conversations,setConversations]=useState<any[]>([]);
  const [messages,setMessages]=useState<any[]>([]);
  const [selectedConversation,setSelectedConversation]=useState("");
  const [agentReply,setAgentReply]=useState("");
  const endpoint="https://txvnpvemxluwpzbvaftc.supabase.co/functions/v1/support-chatbot";
  const activeBot=bots.find(b=>b.id===selected)??bots[0];
  const load=useCallback(async()=>{
    setLoading(true);
    const {data:rows,error}=await supabase.from("support_chatbots" as any).select("id,name,public_key,welcome_message,primary_color,position,status,created_at").order("created_at",{ascending:false});
    if(error)toast.error("Não foi possível carregar seus chatbots.");
    const list=(rows??[]) as Chatbot[];setBots(list);
    if(!selected&&list[0])setSelected(list[0].id);
    if(list.length){const {data:items,error:itemsError}=await supabase.from("support_chatbot_knowledge" as any).select("id,chatbot_id,title,content,created_at").order("created_at",{ascending:false});if(itemsError)toast.error("Não foi possível carregar a base de conhecimento.");setKnowledge((items??[]) as Knowledge[]);}
    else setKnowledge([]);
    if(list.length){const {data:threads}=await supabase.from("support_chatbot_conversations" as any).select("id,chatbot_id,visitor_name,visitor_email,visitor_phone,status,created_at,updated_at").order("updated_at",{ascending:false}).limit(100);setConversations((threads??[]) as any[]);}
    else setConversations([]);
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
  async function updateBot(patch:Record<string,unknown>){
    if(!activeBot)return;
    const {error}=await supabase.from("support_chatbots" as any).update(patch).eq("id",activeBot.id);
    if(error){toast.error("Não foi possível atualizar o chatbot.");return;}
    toast.success("Configuração atualizada.");await load();
  }
  async function openConversation(id:string){
    setSelectedConversation(id);
    const {data,error}=await supabase.from("support_chatbot_messages" as any).select("id,sender,content,created_at").eq("conversation_id",id).order("created_at",{ascending:true});
    if(error)toast.error("Não foi possível carregar as mensagens.");
    setMessages((data??[]) as any[]);
  }
  async function sendAgentReply(){
    const conversation=conversations.find(c=>c.id===selectedConversation);
    if(!conversation||!agentReply.trim())return;
    const {data:user}=await supabase.auth.getUser();
    const {error}=await supabase.from("support_chatbot_messages" as any).insert({conversation_id:selectedConversation,user_id:user.user?.id,sender:"agent",content:agentReply.trim()});
    if(error){toast.error("Não foi possível enviar a resposta.");return;}
    setAgentReply("");await openConversation(selectedConversation);toast.success("Resposta enviada.");
  }
  async function deleteKnowledge(id:string){
    const {error}=await supabase.from("support_chatbot_knowledge" as any).delete().eq("id",id);
    if(error)toast.error("Não foi possível excluir.");else{toast.success("Conteúdo removido.");await load();}
  }
  const tabs:{id:Tab;label:string;icon:any}[]=[{id:"bots",label:"Meus chatbots",icon:Bot},{id:"knowledge",label:"Base de conhecimento",icon:BookOpen},{id:"conversations",label:"Conversas",icon:MessageSquare},{id:"install",label:"Instalação no site",icon:Code2}];
  return <WorkspaceShell data={data}><div className="mx-auto max-w-6xl space-y-6">
    <header className="flex flex-wrap items-end justify-between gap-3"><div><span className="eyebrow">ATENDIMENTO</span><h1 className="mt-2 text-3xl font-bold">Chatbot</h1><p className="subtitle mt-2">Crie assistentes de suporte com IA para os sites dos seus clientes.</p></div><Button variant="outline" onClick={()=>void load()} disabled={loading}><RefreshCw size={16}/> Atualizar</Button></header>
    <nav className="flex flex-wrap gap-2">{tabs.map(t=><Button key={t.id} variant={tab===t.id?"default":"outline"} size="sm" onClick={()=>setTab(t.id)}><t.icon size={15}/>{t.label}</Button>)}</nav>
    {tab==="bots"&&<section className="space-y-4"><div className="flex items-center justify-between gap-3"><div><h2 className="text-xl font-semibold">Seus assistentes</h2><p className="subtitle">Cada chatbot pode atender um site diferente.</p></div><Button onClick={()=>setShowCreate(v=>!v)}><Plus size={16}/> Criar chatbot</Button></div>
      {showCreate&&<div className="rounded-xl border bg-card p-5 space-y-3"><h3 className="font-semibold">Novo chatbot</h3><label className="block space-y-1 text-sm">Nome do chatbot<Input value={name} onChange={e=>setName(e.target.value)} placeholder="Ex.: Suporte da minha loja"/></label><label className="block space-y-1 text-sm">Mensagem de boas-vindas<Textarea value={welcome} onChange={e=>setWelcome(e.target.value)}/></label><div className="grid gap-3 sm:grid-cols-2"><label className="space-y-1 text-sm block">Cor principal<input type="color" className="block h-11 w-full rounded border bg-background p-1" value={color} onChange={e=>setColor(e.target.value)}/></label><label className="space-y-1 text-sm block">Posição<select className="w-full rounded-lg border bg-background p-3" value={position} onChange={e=>setPosition(e.target.value as "left"|"right")}><option value="right">Canto direito</option><option value="left">Canto esquerdo</option></select></label></div><div className="flex justify-end gap-2"><Button variant="outline" onClick={()=>setShowCreate(false)}>Cancelar</Button><Button onClick={()=>void createBot()} disabled={saving}>Criar chatbot</Button></div></div>}
      {loading?<p className="py-8 text-center text-muted-foreground">Carregando…</p>:bots.length===0?<div className="rounded-xl border border-dashed p-10 text-center"><Bot className="mx-auto mb-3"/><strong>Você ainda não criou um chatbot</strong><p className="subtitle mt-1">Crie seu primeiro assistente e configure o conhecimento que ele usará para responder.</p></div>:<div className="grid gap-3 md:grid-cols-2">{bots.map(bot=><article key={bot.id} className={`rounded-xl border bg-card p-4 space-y-3 ${selected===bot.id?"border-primary":""}`}><button className="w-full text-left" onClick={()=>setSelected(bot.id)}><div className="flex items-center gap-3"><span className="rounded-lg p-3" style={{background:bot.primary_color+"22",color:bot.primary_color}}><Bot/></span><div className="min-w-0 flex-1"><strong className="block truncate">{bot.name}</strong><span className="text-xs text-muted-foreground">{bot.status==="active"?"Ativo":bot.status==="paused"?"Pausado":"Rascunho"}</span></div></div></button><div className="flex items-center justify-between"><p className="text-xs text-muted-foreground">Criado em {new Date(bot.created_at).toLocaleDateString("pt-BR")}</p><Button size="sm" variant={bot.status==="active"?"outline":"default"} onClick={()=>{setSelected(bot.id);void supabase.from("support_chatbots" as any).update({status:bot.status==="active"?"paused":"active"}).eq("id",bot.id).then(({error}:any)=>{if(error)toast.error("Não foi possível alterar o status.");else{toast.success(bot.status==="active"?"Chatbot pausado.":"Chatbot ativado.");void load();}})}}>{bot.status==="active"?"Pausar":"Ativar"}</Button></div></article>)}</div>}
    </section>}
    {tab==="knowledge"&&<section className="space-y-4"><div><h2 className="text-xl font-semibold">Base de conhecimento</h2><p className="subtitle">Cadastre respostas, informações da empresa, políticas e perguntas frequentes.</p></div>{!activeBot?<p className="rounded-xl border border-dashed p-8 text-center text-muted-foreground">Crie um chatbot primeiro.</p>:<><div className="rounded-xl border bg-card p-4 space-y-3"><label className="block space-y-1 text-sm">Chatbot<select className="w-full rounded-lg border bg-background p-3" value={activeBot.id} onChange={e=>setSelected(e.target.value)}>{bots.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label><label className="block space-y-1 text-sm">Título<Input value={articleTitle} onChange={e=>setArticleTitle(e.target.value)} placeholder="Ex.: Prazo de entrega"/></label><label className="block space-y-1 text-sm">Informação para o chatbot<Textarea rows={6} value={articleContent} onChange={e=>setArticleContent(e.target.value)} placeholder="Descreva a informação com clareza…"/></label><div className="flex justify-end"><Button onClick={()=>void addKnowledge()} disabled={saving}>Adicionar conteúdo</Button></div></div><div className="space-y-2">{knowledge.filter(k=>k.chatbot_id===activeBot.id).map(k=><article key={k.id} className="flex items-start gap-3 rounded-xl border bg-card p-4"><div className="min-w-0 flex-1"><strong>{k.title}</strong><p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">{k.content}</p></div><Button size="icon" variant="ghost" onClick={()=>void deleteKnowledge(k.id)} aria-label="Excluir conteúdo"><Trash2 size={16}/></Button></article>)}</div></>}</section>}
    {tab==="conversations"&&<section className="grid gap-4 lg:grid-cols-[minmax(240px,0.8fr)_1.2fr]"><div className="space-y-2"><h2 className="text-xl font-semibold">Conversas recebidas</h2>{conversations.length===0?<p className="rounded-xl border border-dashed p-6 text-sm text-muted-foreground">As conversas dos visitantes aparecerão aqui.</p>:conversations.map(c=><button key={c.id} onClick={()=>void openConversation(c.id)} className={`w-full rounded-xl border p-3 text-left ${selectedConversation===c.id?"border-primary bg-primary/5":""}`}><strong className="block">{c.visitor_name||c.visitor_email||"Visitante"}</strong><span className="text-xs text-muted-foreground">{new Date(c.updated_at).toLocaleString("pt-BR")} · {c.status==="human"?"Aguardando você":c.status==="closed"?"Encerrada":"Aberta"}</span></button>)}</div><div className="rounded-xl border bg-card p-4 space-y-3"><h3 className="font-semibold">Mensagens</h3>{!selectedConversation?<p className="py-8 text-center text-sm text-muted-foreground">Selecione uma conversa para ver as mensagens.</p>:messages.length===0?<p className="text-sm text-muted-foreground">Nenhuma mensagem.</p>:<div className="max-h-[480px] space-y-2 overflow-y-auto">{messages.map(m=><div key={m.id} className={`rounded-lg p-3 text-sm ${m.sender==="visitor"?"ml-8 bg-muted":"mr-8 bg-primary/10"}`}><span className="mb-1 block text-xs font-semibold">{m.sender==="visitor"?"Visitante":m.sender==="agent"?"Sua equipe":"Assistente"}</span><p className="whitespace-pre-wrap">{m.content}</p><span className="mt-1 block text-right text-[10px] text-muted-foreground">{new Date(m.created_at).toLocaleString("pt-BR")}</span></div>)}</div>}{selectedConversation&&<><div className="flex gap-2 border-t pt-3"><Input value={agentReply} onChange={e=>setAgentReply(e.target.value)} placeholder="Responder como atendente..." disabled={conversations.find(c=>c.id===selectedConversation)?.status!=="human"}/><Button size="sm" onClick={()=>void sendAgentReply()} disabled={!agentReply.trim()||conversations.find(c=>c.id===selectedConversation)?.status!=="human"}>Enviar</Button></div><div className="flex justify-end gap-2"><Button size="sm" variant="outline" onClick={async()=>{const {error}=await supabase.from("support_chatbot_conversations" as any).update({status:"human"}).eq("id",selectedConversation);if(error)toast.error("Não foi possível assumir a conversa.");else{toast.success("Conversa assumida.");await load();}}}>Assumir atendimento</Button><Button size="sm" variant="outline" onClick={async()=>{const {error}=await supabase.from("support_chatbot_conversations" as any).update({status:"closed"}).eq("id",selectedConversation);if(error)toast.error("Não foi possível encerrar.");else{toast.success("Conversa encerrada.");await load();}}}>Encerrar</Button></div></>}</div></section>}
    {tab==="install"&&<section className="rounded-xl border bg-card p-5 space-y-4"><h2 className="text-xl font-semibold">Instalação no site</h2>{!activeBot?<p className="text-sm text-muted-foreground">Crie um chatbot primeiro.</p>:<><p className="subtitle">Ative o chatbot e copie este código para o HTML do seu site ou para um bloco de código do WordPress.</p><div className="rounded-lg bg-muted p-3"><code className="block break-all text-xs">{`<script src="${endpoint}?key=${activeBot.public_key}" async></script>`}</code><div className="mt-3 flex justify-end"><Button size="sm" variant="outline" onClick={()=>{void navigator.clipboard.writeText(`<script src="${endpoint}?key=${activeBot.public_key}" async></script>`);toast.success("Código copiado.");}}>Copiar código</Button></div></div><label className="block space-y-1 text-sm">Sites autorizados (opcional)<Input value={domains} onChange={e=>setDomains(e.target.value)} placeholder="seudominio.com.br, loja.com.br"/></label><p className="text-xs text-muted-foreground">Deixe vazio para permitir instalação em qualquer site. Informe apenas domínios, sem https:// ou caminhos.</p><div className="flex flex-wrap justify-between gap-2"><Button variant="outline" onClick={()=>setDomains((activeBot as any).allowed_domains?.join(", ")||"")}>Carregar domínios salvos</Button><Button onClick={()=>void updateBot({allowed_domains:domains.split(/[,\s]+/).map(d=>d.trim().toLowerCase()).filter(Boolean)})}>Salvar domínios</Button></div><div className="rounded-lg border p-3 text-sm"><strong>Status: {activeBot.status==="active"?"Ativo":activeBot.status==="paused"?"Pausado":"Rascunho"}</strong><p className="mt-1 text-muted-foreground">O código só responde quando o chatbot estiver ativado.</p><Button className="mt-3" size="sm" onClick={()=>void updateBot({status:activeBot.status==="active"?"paused":"active"})}>{activeBot.status==="active"?"Pausar chatbot":"Ativar chatbot"}</Button></div></>}</section>}
  </div></WorkspaceShell>;
}
