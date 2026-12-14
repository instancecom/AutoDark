import { useCallback, useEffect, useMemo, useState } from "react";
import { MessageCircle, Users, Send, FileText, Clock3, Plus, Search, Trash2, Save, ShieldCheck, Smartphone, CheckCircle2, AlertCircle, MessageSquareText } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { WorkspaceShell } from "@/components/workspace-shell";
import type { WorkspaceData } from "@/lib/workspace";

type Tab = "overview" | "activations" | "campaigns" | "contacts" | "templates" | "history" | "settings";
type Contact = {id:string;name:string;phone:string;consent_status:string;tags:string[];created_at:string};
type Campaign = {id:string;name:string;message:string;status:string;recipient_count:number;scheduled_at:string|null;created_at:string};
type Template = {id:string;name:string;category:string;body:string;status:string;created_at:string};

const tabs: {id:Tab;label:string;icon:typeof MessageCircle}[] = [
  {id:"overview",label:"Visão geral",icon:MessageCircle},
  {id:"activations",label:"Ativações",icon:ShieldCheck},\n  {id:"campaigns",label:"Mensagens e campanhas",icon:Send},
  {id:"contacts",label:"Contatos",icon:Users},
  {id:"templates",label:"Modelos de mensagens",icon:FileText},
  {id:"history",label:"Histórico",icon:Clock3},
  {id:"settings",label:"Configurações",icon:ShieldCheck},
];

export function WhatsAppPage({data}:{data:WorkspaceData}) {
  const [tab,setTab]=useState<Tab>("overview");
  const [contacts,setContacts]=useState<Contact[]>([]);
  const [campaigns,setCampaigns]=useState<Campaign[]>([]);
  const [templates,setTemplates]=useState<Template[]>([]);
  const [loading,setLoading]=useState(true);
  const [saving,setSaving]=useState(false);
  const [search,setSearch]=useState("");
  const [name,setName]=useState("");
  const [phone,setPhone]=useState("");
  const [contactConsent,setContactConsent]=useState(false);
  const [campaignName,setCampaignName]=useState("");
  const [campaignMessage,setCampaignMessage]=useState("");
  const [templateName,setTemplateName]=useState("");
  const [templateBody,setTemplateBody]=useState("");
  const [templateCategory,setTemplateCategory]=useState("MARKETING");\n  const [codeLength,setCodeLength]=useState("6");\n  const [codeExpiry,setCodeExpiry]=useState("10");

  const load=useCallback(async()=>{
    setLoading(true);
    const [c,p,t]=await Promise.all([
      supabase.from("whatsapp_contacts" as any).select("id,name,phone,consent_status,tags,created_at").order("created_at",{ascending:false}).limit(1000),
      supabase.from("whatsapp_campaigns" as any).select("id,name,message,status,recipient_count,scheduled_at,created_at").order("created_at",{ascending:false}).limit(200),
      supabase.from("whatsapp_templates" as any).select("id,name,category,body,status,created_at").order("created_at",{ascending:false}).limit(200),
    ]);
    if(c.error||p.error||t.error) toast.error("Não foi possível carregar os dados do WhatsApp.");
    setContacts((c.data??[]) as Contact[]);setCampaigns((p.data??[]) as Campaign[]);setTemplates((t.data??[]) as Template[]);setLoading(false);
  },[]);
  useEffect(()=>{void load();},[load]);

  const optedIn=contacts.filter(c=>c.consent_status==="subscribed").length;
  const filtered=useMemo(()=>contacts.filter(c=>(c.name+" "+c.phone+" "+(c.tags??[]).join(" ")).toLowerCase().includes(search.toLowerCase())),[contacts,search]);

  async function addContact(){
    const normalized=phone.replace(/\D/g,"");
    if(name.trim().length<2||normalized.length<10){toast.error("Informe o nome e um número de WhatsApp válido.");return;}
    if(!contactConsent){toast.error("Confirme que este contato autorizou receber mensagens.");return;}
    setSaving(true);
    const {error}=await supabase.from("whatsapp_contacts" as any).insert({user_id:data.userId,name:name.trim(),phone:normalized,consent_status:"subscribed",consented_at:new Date().toISOString(),source:"manual"});
    if(error)toast.error(error.code==="23505"?"Este número já está cadastrado.":"Não foi possível cadastrar o contato.");
    else{toast.success("Contato cadastrado.");setName("");setPhone("");setContactConsent(false);await load();}
    setSaving(false);
  }
  async function removeContact(id:string){
    const {error}=await supabase.from("whatsapp_contacts" as any).delete().eq("id",id).eq("user_id",data.userId);
    if(error)toast.error("Não foi possível remover o contato.");else{toast.success("Contato removido.");await load();}
  }
  async function saveActivationSettings(){\n    setSaving(true);\n    const {error}=await supabase.from("whatsapp_activation_settings" as any).upsert({user_id:data.userId,code_length:Number(codeLength),code_expiry_minutes:Number(codeExpiry),updated_at:new Date().toISOString()},{onConflict:"user_id"});\n    if(error)toast.error("Não foi possível salvar as configurações de ativação.");else toast.success("Configurações de ativação salvas.");\n    setSaving(false);\n  }\n  async function saveCampaign(){
    if(!campaignName.trim()||!campaignMessage.trim()){toast.error("Informe o nome e o conteúdo da mensagem.");return;}
    setSaving(true);
    const {error}=await supabase.from("whatsapp_campaigns" as any).insert({user_id:data.userId,name:campaignName.trim(),message:campaignMessage.trim(),status:"draft"});
    if(error)toast.error("Não foi possível salvar o rascunho.");else{toast.success("Rascunho salvo.");setCampaignName("");setCampaignMessage("");await load();}
    setSaving(false);
  }
  async function saveTemplate(){
    if(!templateName.trim()||!templateBody.trim()){toast.error("Informe o nome e o conteúdo do modelo.");return;}
    setSaving(true);
    const {error}=await supabase.from("whatsapp_templates" as any).insert({user_id:data.userId,name:templateName.trim(),category:templateCategory,body:templateBody.trim(),status:"draft"});
    if(error)toast.error("Não foi possível salvar o modelo.");else{toast.success("Modelo salvo como rascunho.");setTemplateName("");setTemplateBody("");await load();}
    setSaving(false);
  }
  const statusLabel=(status:string)=>status==="sent"?"Enviada":status==="failed"?"Falhou":status==="scheduled"?"Agendada":"Rascunho";

  return <WorkspaceShell data={data}><div className="page space-y-6">
    <div className="page-heading flex flex-wrap items-start justify-between gap-4"><div><p className="eyebrow">REDES</p><h1>WhatsApp</h1><p className="subtitle">Gerencie contatos, mensagens, campanhas e ativações em um só lugar.</p></div><div className="flex items-center gap-2 rounded-lg border bg-card px-3 py-2 text-sm text-muted-foreground"><span className="h-2 w-2 rounded-full bg-amber-500"/><span>Conexão pendente</span></div></div>
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      <div className="rounded-xl border bg-card p-4"><div className="flex items-center gap-2 text-muted-foreground"><Users size={17}/> Contatos</div><p className="mt-2 text-3xl font-semibold">{contacts.length}</p><p className="text-xs text-muted-foreground">{optedIn} autorizados a receber mensagens</p></div>
      <div className="rounded-xl border bg-card p-4"><div className="flex items-center gap-2 text-muted-foreground"><Send size={17}/> Campanhas</div><p className="mt-2 text-3xl font-semibold">{campaigns.length}</p><p className="text-xs text-muted-foreground">Rascunhos e campanhas cadastradas</p></div>
      <div className="rounded-xl border bg-card p-4"><div className="flex items-center gap-2 text-muted-foreground"><FileText size={17}/> Modelos</div><p className="mt-2 text-3xl font-semibold">{templates.length}</p><p className="text-xs text-muted-foreground">Mensagens prontas para configurar</p></div>
    </div>
    <div className="flex gap-2 overflow-x-auto border-b pb-3">{tabs.map(item=><Button key={item.id} size="sm" variant={tab===item.id?"default":"outline"} className="shrink-0" onClick={()=>setTab(item.id)}><item.icon size={15}/>{item.label}</Button>)}</div>
    {loading?<p className="py-12 text-center text-muted-foreground">Carregando WhatsApp…</p>:<>
      {tab==="overview"&&<div className="grid gap-5 xl:grid-cols-2">
        <section className="rounded-xl border bg-card p-5 space-y-4"><div className="flex items-center gap-2"><Smartphone size={19}/><h2 className="font-semibold text-lg">Conecte seu WhatsApp</h2></div><p className="text-sm text-muted-foreground">Conecte o número da sua empresa para ativar os envios, receber atualizações e acompanhar suas conversas.</p><div className="rounded-lg border bg-muted/30 p-4 flex items-start gap-3"><AlertCircle className="mt-0.5 text-amber-500" size={18}/><div><p className="font-medium text-sm">Integração ainda não ativada</p><p className="text-xs text-muted-foreground mt-1">A conexão com a Meta será habilitada na próxima etapa.</p></div></div><Button disabled><MessageCircle size={16}/> Conectar WhatsApp</Button></section>
        <section className="rounded-xl border bg-card p-5 space-y-3"><h2 className="font-semibold text-lg">O que você pode organizar</h2>{[{icon:MessageSquareText,title:"Mensagens de ativação",desc:"Prepare modelos para códigos de confirmação e validação."},{icon:Send,title:"Campanhas promocionais",desc:"Organize mensagens para novidades, ofertas e comunicados."},{icon:Users,title:"Sua lista de contatos",desc:"Mantenha os contatos e as autorizações organizados."}].map(item=><div key={item.title} className="flex gap-3 rounded-lg border p-3"><item.icon size={18} className="mt-0.5 text-muted-foreground"/><div><p className="text-sm font-medium">{item.title}</p><p className="text-xs text-muted-foreground">{item.desc}</p></div></div>)}</section>
      </div>}
      {tab==="activations"&&<div className="grid gap-5 xl:grid-cols-2">\n        <section className="rounded-xl border bg-card p-5 space-y-4"><div><p className="eyebrow">VALIDAÇÃO DE CLIENTES</p><h2 className="text-lg font-semibold">Configurar códigos de ativação</h2><p className="text-sm text-muted-foreground">Defina como os códigos de confirmação serão gerados e enviados aos seus clientes.</p></div><div className="space-y-1"><label className="text-sm font-medium">Tamanho do código</label><select className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={codeLength} onChange={e=>setCodeLength(e.target.value)}><option value="4">4 dígitos</option><option value="6">6 dígitos</option><option value="8">8 dígitos</option></select></div><div className="space-y-1"><label className="text-sm font-medium">Validade do código</label><select className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={codeExpiry} onChange={e=>setCodeExpiry(e.target.value)}><option value="5">5 minutos</option><option value="10">10 minutos</option><option value="15">15 minutos</option><option value="30">30 minutos</option></select></div><Button onClick={()=>void saveActivationSettings()} disabled={saving}><Save size={16}/> Salvar configurações</Button></section>\n        <section className="rounded-xl border bg-card p-5 space-y-3"><div className="flex items-center gap-2"><ShieldCheck size={18}/><h2 className="font-semibold text-lg">Como funcionará</h2></div><ol className="list-decimal space-y-3 pl-5 text-sm text-muted-foreground"><li>Seu sistema solicita um código para um cliente.</li><li>A AutoDark gera um código único e envia pelo WhatsApp conectado.</li><li>O cliente informa o código no seu sistema.</li><li>A validação confirma o código, respeitando validade e uso único.</li></ol><div className="rounded-lg border bg-muted/30 p-3 flex items-start gap-2"><AlertCircle size={17} className="mt-0.5 text-amber-500"/><p className="text-xs text-muted-foreground">A geração, o envio e a validação segura serão ativados na etapa de Edge Functions. Nenhum código real é gerado nesta etapa.</p></div></section>\n      </div>}\n      {tab==="campaigns"&&<div className="grid gap-5 xl:grid-cols-2">
        <section className="rounded-xl border bg-card p-5 space-y-4"><div><p className="eyebrow">EDITOR</p><h2 className="text-lg font-semibold">Preparar mensagem ou campanha</h2><p className="text-sm text-muted-foreground">Salve o conteúdo como rascunho. O envio será ativado após a conexão.</p></div><div className="space-y-1"><label className="text-sm font-medium">Nome interno</label><Input value={campaignName} onChange={e=>setCampaignName(e.target.value)} placeholder="Ex.: Oferta de fim de ano"/></div><div className="space-y-1"><label className="text-sm font-medium">Mensagem</label><Textarea rows={7} value={campaignMessage} onChange={e=>setCampaignMessage(e.target.value)} placeholder="Escreva sua mensagem. Personalização e modelos aprovados serão conectados na próxima etapa."/></div><div className="flex justify-between text-xs text-muted-foreground"><span>Use somente contatos que autorizaram receber mensagens.</span><span>{campaignMessage.length}/4096</span></div><Button onClick={()=>void saveCampaign()} disabled={saving}><Save size={16}/> Salvar rascunho</Button></section>
        <section className="rounded-xl border bg-card p-5 space-y-3"><h2 className="font-semibold text-lg">Suas campanhas</h2>{campaigns.length===0?<p className="py-8 text-center text-sm text-muted-foreground">Nenhuma campanha criada.</p>:campaigns.map(c=><div key={c.id} className="rounded-lg border p-3"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="font-medium">{c.name}</p><p className="mt-1 text-xs text-muted-foreground line-clamp-2">{c.message}</p></div><span className="rounded-full bg-muted px-2 py-1 text-xs">{statusLabel(c.status)}</span></div><p className="mt-2 text-xs text-muted-foreground">{new Date(c.created_at).toLocaleDateString("pt-BR")}</p></div>)}</section>
      </div>}
      {tab==="contacts"&&<div className="grid gap-5 xl:grid-cols-[340px_minmax(0,1fr)]">
        <section className="rounded-xl border bg-card p-5 space-y-3"><h2 className="font-semibold text-lg">Adicionar contato</h2><div className="space-y-1"><label className="text-sm font-medium">Nome</label><Input value={name} onChange={e=>setName(e.target.value)} placeholder="Nome do contato"/></div><div className="space-y-1"><label className="text-sm font-medium">WhatsApp com DDI</label><Input value={phone} onChange={e=>setPhone(e.target.value)} placeholder="5511999999999"/></div><label className="flex items-start gap-2 text-xs text-muted-foreground"><input type="checkbox" checked={contactConsent} onChange={e=>setContactConsent(e.target.checked)} className="mt-0.5"/> Confirmo que esta pessoa autorizou receber mensagens neste número.</label><Button onClick={()=>void addContact()} disabled={saving}><Plus size={16}/> Adicionar contato</Button><p className="text-xs text-muted-foreground">Cadastre somente pessoas que deram consentimento para receber mensagens.</p></section>
        <section className="rounded-xl border bg-card p-5 space-y-3"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold text-lg">Seus contatos ({contacts.length})</h2><div className="relative w-full sm:w-64"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"/><Input className="pl-9" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Buscar contato"/></div></div>{filtered.length===0?<p className="py-8 text-center text-sm text-muted-foreground">Nenhum contato encontrado.</p>:<div className="divide-y">{filtered.map(c=><div key={c.id} className="flex items-center justify-between gap-3 py-3"><div className="min-w-0"><p className="font-medium text-sm">{c.name}</p><p className="text-xs text-muted-foreground">+{c.phone} · {c.consent_status==="subscribed"?"Autorizado":"Sem autorização ativa"}</p></div><Button size="icon" variant="ghost" aria-label="Remover contato" onClick={()=>void removeContact(c.id)}><Trash2 size={16}/></Button></div>)}</div>}</section>
      </div>}
      {tab==="templates"&&<div className="grid gap-5 xl:grid-cols-2">
        <section className="rounded-xl border bg-card p-5 space-y-3"><h2 className="font-semibold text-lg">Novo modelo</h2><div className="space-y-1"><label className="text-sm font-medium">Nome do modelo</label><Input value={templateName} onChange={e=>setTemplateName(e.target.value)} placeholder="Ex.: Código de ativação"/></div><div className="space-y-1"><label className="text-sm font-medium">Categoria</label><select className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={templateCategory} onChange={e=>setTemplateCategory(e.target.value)}><option value="AUTHENTICATION">Autenticação</option><option value="UTILITY">Utilidade</option><option value="MARKETING">Marketing</option></select></div><div className="space-y-1"><label className="text-sm font-medium">Conteúdo</label><Textarea rows={6} value={templateBody} onChange={e=>setTemplateBody(e.target.value)} placeholder="Olá {{nome}}. Seu código é {{codigo}}."/></div><p className="text-xs text-muted-foreground">Os modelos serão enviados para análise e aprovação antes de serem usados no WhatsApp.</p><Button onClick={()=>void saveTemplate()} disabled={saving}><Save size={16}/> Salvar modelo</Button></section>
        <section className="rounded-xl border bg-card p-5 space-y-3"><h2 className="font-semibold text-lg">Modelos salvos</h2>{templates.length===0?<p className="py-8 text-center text-sm text-muted-foreground">Nenhum modelo salvo.</p>:templates.map(t=><div key={t.id} className="rounded-lg border p-3"><div className="flex items-center justify-between gap-2"><p className="font-medium">{t.name}</p><span className="rounded-full bg-muted px-2 py-1 text-xs">{t.category==="AUTHENTICATION"?"Autenticação":t.category==="UTILITY"?"Utilidade":"Marketing"}</span></div><p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">{t.body}</p><p className="mt-2 text-xs text-muted-foreground">Rascunho · aguardando configuração da conexão</p></div>)}</section>
      </div>}
      {tab==="history"&&<section className="rounded-xl border bg-card p-5"><h2 className="font-semibold text-lg">Histórico de envios</h2><div className="py-12 text-center"><Clock3 className="mx-auto mb-2 text-muted-foreground"/><p className="font-medium">Nenhum envio registrado</p><p className="text-sm text-muted-foreground mt-1">Quando a integração estiver ativa, os envios e seus status aparecerão aqui.</p></div></section>}
      {tab==="settings"&&<section className="max-w-2xl rounded-xl border bg-card p-5 space-y-4"><h2 className="font-semibold text-lg">Configurações do WhatsApp</h2><div className="flex items-start gap-3 rounded-lg border p-4"><ShieldCheck size={18} className="mt-0.5 text-muted-foreground"/><div><p className="font-medium text-sm">Conexão empresarial</p><p className="text-xs text-muted-foreground mt-1">A conexão segura de cada empresa será configurada na próxima etapa.</p></div></div><div className="flex items-start gap-3 rounded-lg border p-4"><CheckCircle2 size={18} className="mt-0.5 text-muted-foreground"/><div><p className="font-medium text-sm">Consentimento de contatos</p><p className="text-xs text-muted-foreground mt-1">Mantenha a autorização dos contatos e respeite pedidos para não receber novas mensagens.</p></div></div><p className="text-xs text-muted-foreground">O módulo WhatsApp faz parte da sua área de redes sociais.</p></section>}
    </>}
  </div></WorkspaceShell>;
}
