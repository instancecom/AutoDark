import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Mail, Users, FolderOpen, Plus, Trash2, FileText, RefreshCw, AlertCircle, Send, Pencil, CalendarDays, Clock, Eye, Sparkles, Copy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { WorkspaceShell } from "@/components/workspace-shell";
import { Calendar } from "@/components/ui/calendar";
import type { WorkspaceData } from "@/lib/workspace";
import { sendEmailCampaign } from "@/lib/email-campaigns.functions";

type EmailList = { id:string; name:string; description:string; created_at:string };
type Contact = { id:string; email:string; first_name:string; consent_status:string; created_at:string; tags:string[] };
type Campaign = { id:string; name:string; subject:string; preview_text:string; body_text:string; status:string; recipient_count:number; accepted_count:number; delivered_count:number; opened_count:number; clicked_count:number; bounced_count:number; scheduled_at:string|null; created_at:string; list_id:string|null };
type Tab = "campaigns" | "contacts" | "lists";

function parseCsvLine(line:string):string[] {
  const values:string[]=[]; let value=""; let quoted=false;
  for(let i=0;i<line.length;i++){const ch=line[i];if(ch==='"'){if(quoted&&line[i+1]==='"'){value+='"';i++;}else quoted=!quoted;}else if(ch===","&&!quoted){values.push(value.trim());value="";}else value+=ch;}
  values.push(value.trim());return values;
}
function parseCsv(text:string) {
  const lines=text.replace(/^\uFEFF/,"").split(/\r?\n/).filter(line=>line.trim());
  if(lines.length<2)return [];
  const headers=parseCsvLine(lines[0]).map(v=>v.toLowerCase());
  const emailIndex=headers.findIndex(v=>["email","e-mail","e_mail"].includes(v));
  const nameIndex=headers.findIndex(v=>["nome","name","first_name","firstname"].includes(v));
  if(emailIndex<0)throw new Error("O CSV precisa ter uma coluna chamada email.");
  return lines.slice(1).map(line=>{const row=parseCsvLine(line);return {email:(row[emailIndex]??"").trim().toLowerCase(),first_name:nameIndex>=0?(row[nameIndex]??"").trim():""};}).filter(row=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.email));
}

export function EmailCampaignsPage({data}:{data:WorkspaceData}) {
  const [tab,setTab]=useState<Tab>("campaigns");
  const [lists,setLists]=useState<EmailList[]>([]);
  const [contacts,setContacts]=useState<Contact[]>([]);
  const [campaigns,setCampaigns]=useState<Campaign[]>([]);
  const [loading,setLoading]=useState(true);
  const [search,setSearch]=useState("");
  const [selectedList,setSelectedList]=useState("");
  const [listName,setListName]=useState("");
  const [listDescription,setListDescription]=useState("");
  const [contactEmail,setContactEmail]=useState("");
  const [contactName,setContactName]=useState("");
  const [contactTags,setContactTags]=useState("");
  const [tagFilter,setTagFilter]=useState("");
  const [templates,setTemplates]=useState<Array<{id:string;name:string;subject:string;preview_text:string;body_text:string}>>([]);
  const [templateName,setTemplateName]=useState("");
  const [consentConfirmed,setConsentConfirmed]=useState(false);
  const [campaignName,setCampaignName]=useState("");
  const [campaignSubject,setCampaignSubject]=useState("");
  const [campaignPreview,setCampaignPreview]=useState("");
  const [campaignBody,setCampaignBody]=useState("");
  const [campaignList,setCampaignList]=useState("");
  const [campaignScheduledAt,setCampaignScheduledAt]=useState("");
  const [showEmailPreview,setShowEmailPreview]=useState(true);
  const [editingCampaignId,setEditingCampaignId]=useState<string|null>(null);
  const [saving,setSaving]=useState(false);
  const fileRef=useRef<HTMLInputElement>(null);
  const openedQueryCampaign=useRef(false);
  const sendCampaignFn=useServerFn(sendEmailCampaign);

  const load=useCallback(async()=>{
    setLoading(true);
    const [l,c,p]=await Promise.all([
      supabase.from("email_lists" as any).select("id,name,description,created_at").order("created_at",{ascending:false}),
      supabase.from("email_contacts" as any).select("id,email,first_name,consent_status,created_at,tags").order("created_at",{ascending:false}).limit(1000),
      supabase.from("email_campaigns" as any).select("id,name,subject,preview_text,body_text,status,recipient_count,accepted_count,delivered_count,opened_count,clicked_count,bounced_count,scheduled_at,created_at,list_id").order("updated_at",{ascending:false}).limit(200),
    ]);
    if(l.error||c.error||p.error){toast.error("Não foi possível carregar os dados de e-mail. Tente novamente.");}
    setLists((l.data??[]) as EmailList[]);setContacts((c.data??[]) as Contact[]);setCampaigns((p.data??[]) as Campaign[]);setLoading(false);
    const {data: savedTemplates}=await supabase.from("email_campaign_templates" as any).select("id,name,subject,preview_text,body_text").order("updated_at",{ascending:false});
    setTemplates((savedTemplates??[]) as typeof templates);
  },[]);
  useEffect(()=>{void load();},[load]);

  const activeContacts=contacts.filter(c=>c.consent_status==="subscribed").length;
  const filteredContacts=useMemo(()=>contacts.filter(c=>(c.email+" "+c.first_name+" "+(c.tags??[]).join(" ")).toLowerCase().includes(search.toLowerCase())&&(!tagFilter||((c.tags??[]).some(tag=>tag.toLowerCase()===tagFilter.toLowerCase())))),[contacts,search,tagFilter]);

  async function createList(){
    if(!listName.trim())return;
    setSaving(true);
    const {error}=await supabase.from("email_lists" as any).insert({user_id:data.userId,name:listName.trim(),description:listDescription.trim()});
    if(error)toast.error("Não foi possível criar a lista.");else{toast.success("Lista criada.");setListName("");setListDescription("");await load();}
    setSaving(false);
  }
  async function addContact(){
    const email=contactEmail.trim().toLowerCase();
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){toast.error("Informe um e-mail válido.");return;}
    if(!selectedList){toast.error("Selecione uma lista para adicionar o contato.");return;}
    if(!consentConfirmed){toast.error("Confirme que possui autorização para enviar e-mails a este contato.");return;}
    setSaving(true);
    const {data:existing}=await supabase.from("email_contacts" as any).select("id").eq("normalized_email",email).maybeSingle();
    let contactId=existing?.id;
    if(!contactId){
      const {data:created,error}=await supabase.from("email_contacts" as any).insert({user_id:data.userId,email,normalized_email:email,first_name:contactName.trim(),consent_status:"subscribed",consented_at:new Date().toISOString(),source:"manual",tags:[...new Set(contactTags.split(",").map(tag=>tag.trim()).filter(Boolean))]}).select("id").single();
      if(error){toast.error("Não foi possível cadastrar o contato.");setSaving(false);return;}contactId=created.id;
    }
    const {error}=await supabase.from("email_list_contacts" as any).upsert({user_id:data.userId,list_id:selectedList,contact_id:contactId},{onConflict:"user_id,list_id,contact_id",ignoreDuplicates:true});
    if(error)toast.error("Contato salvo, mas não foi possível vinculá-lo à lista.");else{toast.success("Contato adicionado.");setContactEmail("");setContactName("");setContactTags("");setConsentConfirmed(false);await load();}
    setSaving(false);
  }
  async function importCsv(file?:File){
    if(!file)return;
    if(!selectedList){toast.error("Selecione primeiro a lista que receberá a importação.");return;}
    if(!consentConfirmed){toast.error("Confirme que todos os contatos importados autorizaram o recebimento de e-mails.");return;}
    if(file.size>5*1024*1024){toast.error("O CSV deve ter no máximo 5 MB.");return;}
    setSaving(true);
    try{
      const rows=parseCsv(await file.text()).slice(0,500);
      if(!rows.length)throw new Error("Nenhum endereço válido foi encontrado no CSV.");
      const unique=[...new Map(rows.map(row=>[row.email,row])).values()];
      const records=unique.map(row=>({user_id:data.userId,email:row.email,normalized_email:row.email,first_name:row.first_name,consent_status:"subscribed",consented_at:new Date().toISOString(),source:"csv"}));
      const {error}=await supabase.from("email_contacts" as any).upsert(records,{onConflict:"user_id,normalized_email",ignoreDuplicates:true});
      if(error)throw new Error("Não foi possível importar os contatos.");
      const {data:all,error:readError}=await supabase.from("email_contacts" as any).select("id,normalized_email").in("normalized_email",unique.map(row=>row.email));
      if(readError)throw new Error("Os contatos foram importados, mas não foi possível vinculá-los à lista.");
      const links=(all??[]).map((c:any)=>({user_id:data.userId,list_id:selectedList,contact_id:c.id}));
      const {error:linkError}=await supabase.from("email_list_contacts" as any).upsert(links,{onConflict:"user_id,list_id,contact_id",ignoreDuplicates:true});
      if(linkError)throw new Error("Não foi possível vincular os contatos à lista.");
      toast.success(`${unique.length} contatos processados. Contatos já cadastrados mantiveram seu status de consentimento.`);
      await load();
    }catch(error){toast.error(error instanceof Error?error.message:"Falha na importação.");}
    setSaving(false);if(fileRef.current)fileRef.current.value="";
  }
  async function saveTemplate(){
    if(!templateName.trim()||!campaignSubject.trim()||!campaignBody.trim()){toast.error("Informe um nome, assunto e mensagem para salvar o modelo.");return;}
    const {error}=await supabase.from("email_campaign_templates" as any).insert({user_id:data.userId,name:templateName.trim(),subject:campaignSubject.trim(),preview_text:campaignPreview.trim(),body_text:campaignBody.trim()});
    if(error)toast.error("Não foi possível salvar o modelo.");else{toast.success("Modelo salvo.");setTemplateName("");const {data:rows}=await supabase.from("email_campaign_templates" as any).select("id,name,subject,preview_text,body_text").order("updated_at",{ascending:false});setTemplates((rows??[]) as typeof templates);}
  }
  function applyTemplate(id:string){const item=templates.find(template=>template.id===id);if(!item)return;setCampaignSubject(item.subject);setCampaignPreview(item.preview_text);setCampaignBody(item.body_text);toast.success("Modelo aplicado à campanha.");}
  async function createCampaign(){
    if(!campaignName.trim()||!campaignSubject.trim()||!campaignBody.trim()||!campaignList){toast.error("Preencha nome, assunto, mensagem e lista de destinatários.");return;}
    setSaving(true);
    const {data:members,error:memberError}=await supabase.from("email_list_contacts" as any).select("contact_id").eq("list_id",campaignList);
    if(memberError){toast.error("Não foi possível consultar os contatos da lista.");setSaving(false);return;}
    const ids=(members??[]).map((m:any)=>m.contact_id);
    let count=0;
    if(ids.length){const result=await supabase.from("email_contacts" as any).select("id",{count:"exact",head:true}).in("id",ids).eq("consent_status","subscribed");if(result.error){toast.error("Não foi possível contar os destinatários.");setSaving(false);return;}count=result.count??0;}
    const scheduledAt=campaignScheduledAt ? new Date(campaignScheduledAt) : null;
    if(scheduledAt && (Number.isNaN(scheduledAt.getTime()) || scheduledAt.getTime() <= Date.now())){toast.error("Escolha uma data e horário futuros para agendar.");setSaving(false);return;}
    const payload={list_id:campaignList,name:campaignName.trim(),subject:campaignSubject.trim(),preview_text:campaignPreview.trim(),body_text:campaignBody.trim(),status:"draft",scheduled_at:scheduledAt?.toISOString()??null,recipient_count:count??0,updated_at:new Date().toISOString()};
    const result=editingCampaignId
      ? await supabase.from("email_campaigns" as any).update(payload).eq("id",editingCampaignId).eq("user_id",data.userId)
      : await supabase.from("email_campaigns" as any).insert({...payload,user_id:data.userId});
    if(result.error)toast.error("Não foi possível salvar a campanha.");else{toast.success(editingCampaignId?"Rascunho atualizado.":"Campanha salva como rascunho.");setCampaignName("");setCampaignSubject("");setCampaignPreview("");setCampaignBody("");setCampaignList("");setCampaignScheduledAt("");setEditingCampaignId(null);await load();}
    setSaving(false);
  }
  function editCampaign(campaign:Campaign){const date=campaign.scheduled_at?new Date(campaign.scheduled_at):null;const localValue=date&&!Number.isNaN(date.getTime())?[date.getFullYear(),String(date.getMonth()+1).padStart(2,"0"),String(date.getDate()).padStart(2,"0")].join("-")+"T"+[String(date.getHours()).padStart(2,"0"),String(date.getMinutes()).padStart(2,"0")].join(":"):"";setEditingCampaignId(campaign.id);setCampaignName(campaign.name);setCampaignSubject(campaign.subject);setCampaignPreview(campaign.preview_text);setCampaignBody(campaign.body_text);setCampaignList(campaign.list_id??"");setCampaignScheduledAt(localValue);setTab("campaigns");window.scrollTo({top:0,behavior:"smooth"});}
  useEffect(()=>{if(loading||openedQueryCampaign.current)return;const campaignId=new URLSearchParams(window.location.search).get("campaign");if(!campaignId)return;const campaign=campaigns.find(item=>item.id===campaignId);if(campaign){openedQueryCampaign.current=true;editCampaign(campaign);}},[loading,campaigns]);
  const scheduledDate = campaignScheduledAt ? new Date(campaignScheduledAt) : undefined;
  const selectedScheduleDay = scheduledDate && !Number.isNaN(scheduledDate.getTime()) ? new Date(scheduledDate.getFullYear(),scheduledDate.getMonth(),scheduledDate.getDate()) : undefined;
  function chooseScheduleDay(date?:Date){if(!date){setCampaignScheduledAt("");return;}const time=campaignScheduledAt ? campaignScheduledAt.slice(11,16) : "10:00";const localDate=[date.getFullYear(),String(date.getMonth()+1).padStart(2,"0"),String(date.getDate()).padStart(2,"0")].join("-");setCampaignScheduledAt(`${localDate}T${time}`);}
  function chooseScheduleTime(time:string){if(!campaignScheduledAt){const now=new Date();const day=[now.getFullYear(),String(now.getMonth()+1).padStart(2,"0"),String(now.getDate()).padStart(2,"0")].join("-");setCampaignScheduledAt(`${day}T${time}`);}else setCampaignScheduledAt(`${campaignScheduledAt.slice(0,10)}T${time}`);}
  async function sendCampaign(id:string){
    const campaign=campaigns.find(item=>item.id===id);
    if(!campaign||!window.confirm(`Enviar “${campaign.name}” para ${campaign.recipient_count} contatos elegíveis? Esta ação não pode ser desfeita.`))return;
    setSaving(true);
    try{const result=await sendCampaignFn({data:{campaignId:id}});
      if(result.ok){toast.success(`Campanha aceita pelo provedor para ${result.accepted} destinatários.`);await load();}
      else toast.error(result.error??"Não foi possível enviar a campanha.");
    }catch{toast.error("Falha de comunicação ao iniciar o envio. Atualize a página e confira o status antes de tentar novamente.");}
    setSaving(false);
  }
  async function updateContactTags(contact:Contact){
    const value=window.prompt("Tags separadas por vírgula:",(contact.tags??[]).join(", "));
    if(value===null)return;
    const tags=[...new Set(value.split(",").map(tag=>tag.trim()).filter(Boolean).map(tag=>tag.slice(0,40)))];
    const {error}=await supabase.from("email_contacts" as any).update({tags}).eq("id",contact.id).eq("user_id",data.userId);
    if(error)toast.error("Não foi possível atualizar as tags.");else{toast.success("Tags atualizadas.");await load();}
  }
  async function duplicateCampaign(campaign:Campaign){
    const {error}=await supabase.from("email_campaigns" as any).insert({user_id:data.userId,list_id:campaign.list_id,name:"Cópia de "+campaign.name,subject:campaign.subject,preview_text:campaign.preview_text,body_text:campaign.body_text,status:"draft",scheduled_at:null,recipient_count:campaign.recipient_count});
    if(error)toast.error("Não foi possível duplicar a campanha.");else{toast.success("Campanha duplicada como rascunho.");await load();}
  }
  async function deleteCampaign(id:string){
    const {error}=await supabase.from("email_campaigns" as any).delete().eq("id",id);
    if(error)toast.error("Não foi possível excluir a campanha.");else{toast.success("Campanha excluída.");await load();}
  }
  async function deleteContact(id:string){
    const {error}=await supabase.from("email_contacts" as any).delete().eq("id",id);
    if(error)toast.error("Não foi possível excluir o contato.");else{toast.success("Contato removido.");await load();}
  }
  const campaignStatus=(status:string)=>status==="sent"?"Enviada":status==="failed"?"Falhou (envio interrompido)":status==="scheduled"?"Agendada":status==="sending"?"Enviando": "Rascunho";

  return <WorkspaceShell data={data}><div className="page space-y-6">
    <div className="page-heading flex flex-wrap items-start justify-between gap-4"><div><p className="eyebrow">REDES</p><h1>Campanhas de e-mail</h1><p className="subtitle">Organize seus contatos e prepare campanhas para sua própria audiência.</p></div><Button onClick={()=>setTab("campaigns")}><Plus size={16}/> Nova campanha</Button></div>
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
      <div className="rounded-xl border bg-card p-4"><div className="flex items-center gap-2 text-muted-foreground"><Users size={17}/> Contatos cadastrados</div><p className="mt-2 text-3xl font-semibold">{contacts.length}</p><p className="text-xs text-muted-foreground">{activeContacts} com consentimento ativo</p></div>
      <div className="rounded-xl border bg-card p-4"><div className="flex items-center gap-2 text-muted-foreground"><FolderOpen size={17}/> Listas</div><p className="mt-2 text-3xl font-semibold">{lists.length}</p><p className="text-xs text-muted-foreground">Audiências separadas</p></div>
      <div className="rounded-xl border bg-card p-4"><div className="flex items-center gap-2 text-muted-foreground"><Mail size={17}/> Campanhas</div><p className="mt-2 text-3xl font-semibold">{campaigns.length}</p><p className="text-xs text-muted-foreground">Rascunhos e histórico</p></div>
    </div>
    <div className="flex flex-wrap gap-2 border-b pb-3">{([{id:"campaigns",label:"Campanhas",icon:Mail},{id:"contacts",label:"Contatos",icon:Users},{id:"lists",label:"Listas",icon:FolderOpen}] as const).map(item=><Button key={item.id} size="sm" variant={tab===item.id?"default":"outline"} onClick={()=>setTab(item.id)}><item.icon size={15}/>{item.label}</Button>)}</div>
    {loading?<p className="py-12 text-center text-muted-foreground">Carregando central de e-mail…</p>:<>
    {tab==="campaigns"&&<div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.1fr)_minmax(320px,.9fr)] gap-5">
      <section className="rounded-xl border bg-card p-5 space-y-4"><div className="flex items-start justify-between gap-3"><div><p className="eyebrow flex items-center gap-2"><Sparkles size={13}/> EDITOR DE CAMPANHA</p><h2 className="font-semibold text-xl">{editingCampaignId?"Editar campanha":"Criar campanha"}</h2><p className="text-sm text-muted-foreground mt-1">Monte sua mensagem e acompanhe a prévia antes de enviar.</p></div><span className="rounded-full bg-primary/10 text-primary px-3 py-1 text-xs font-medium">E-mail</span></div><div className="rounded-lg border bg-muted/20 p-3 space-y-2"><div className="flex flex-wrap gap-2"><select className="h-10 min-w-0 flex-1 rounded-md border bg-background px-3 text-sm" defaultValue="" onChange={e=>applyTemplate(e.target.value)}><option value="">Usar modelo salvo…</option>{templates.map(template=><option key={template.id} value={template.id}>{template.name}</option>)}</select><Input className="max-w-[190px]" value={templateName} onChange={e=>setTemplateName(e.target.value)} placeholder="Nome do modelo"/><Button type="button" variant="outline" onClick={()=>void saveTemplate()} disabled={saving}>Salvar modelo</Button></div><p className="text-xs text-muted-foreground">Reaproveite assuntos e mensagens nas próximas campanhas.</p></div><div className="space-y-1"><label className="text-sm font-medium">Nome interno</label><Input value={campaignName} onChange={e=>setCampaignName(e.target.value)} placeholder="Ex.: Novidades da semana"/></div><div className="space-y-1"><label className="text-sm font-medium">Lista de destinatários</label><select className="w-full h-10 rounded-md border bg-background px-3 text-sm" value={campaignList} onChange={e=>setCampaignList(e.target.value)}><option value="">Selecione uma lista</option>{lists.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}</select></div><div className="space-y-1"><label className="text-sm font-medium">Assunto do e-mail</label><Input value={campaignSubject} onChange={e=>setCampaignSubject(e.target.value)} maxLength={180} placeholder="O assunto que aparecerá na caixa de entrada"/></div><div className="space-y-1"><label className="text-sm font-medium">Prévia (opcional)</label><Input value={campaignPreview} onChange={e=>setCampaignPreview(e.target.value)} maxLength={180} placeholder="Texto exibido ao lado do assunto"/></div><div className="rounded-xl border bg-muted/20 p-4 space-y-3"><div className="flex items-center justify-between gap-2"><div><h3 className="font-semibold flex items-center gap-2"><CalendarDays size={17}/> Quando enviar?</h3><p className="text-xs text-muted-foreground mt-1">Escolha uma data no calendário e defina o horário.</p></div><Button type="button" size="sm" variant="ghost" onClick={()=>setCampaignScheduledAt("")}>Enviar agora</Button></div><div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_150px] gap-3 items-start"><div className="rounded-lg border bg-card p-2"><Calendar mode="single" selected={selectedScheduleDay} onSelect={chooseScheduleDay} disabled={{before:new Date(new Date().getFullYear(),new Date().getMonth(),new Date().getDate())}} className="w-full" /></div><div className="space-y-2"><label className="text-sm font-medium flex items-center gap-2"><Clock size={14}/> Horário</label><Input type="time" value={campaignScheduledAt ? campaignScheduledAt.slice(11,16) : "10:00"} onChange={e=>chooseScheduleTime(e.target.value)} disabled={!campaignScheduledAt}/><div className="rounded-lg bg-background border p-3 text-sm"><span className="text-xs text-muted-foreground block mb-1">Programação</span><strong>{campaignScheduledAt ? new Date(campaignScheduledAt).toLocaleString("pt-BR",{dateStyle:"medium",timeStyle:"short"}) : "Envio imediato"}</strong></div><p className="text-xs text-muted-foreground">O horário é considerado no fuso da sua conta.</p></div></div></div><div className="space-y-1"><div className="flex items-center justify-between"><label className="text-sm font-medium">Mensagem</label><span className="text-xs text-muted-foreground">{campaignBody.length} caracteres</span></div><Textarea value={campaignBody} onChange={e=>setCampaignBody(e.target.value)} rows={9} placeholder="Escreva o conteúdo da sua campanha…"/></div><div className="rounded-xl border bg-background overflow-hidden"><button type="button" className="w-full flex items-center justify-between p-3 text-sm font-medium" onClick={()=>setShowEmailPreview(v=>!v)}><span className="flex items-center gap-2"><Eye size={15}/> Prévia do e-mail</span><span className="text-muted-foreground">{showEmailPreview?"Ocultar":"Visualizar"}</span></button>{showEmailPreview&&<div className="border-t p-4 space-y-3"><div className="text-xs text-muted-foreground">PRÉVIA DA CAIXA DE ENTRADA</div><div><p className="font-semibold">{campaignSubject||"Assunto da sua campanha"}</p><p className="text-sm text-muted-foreground">{campaignPreview||"O texto de prévia aparecerá aqui."}</p></div><div className="border-t pt-3"><div className="text-xs text-muted-foreground mb-2">CONTEÚDO DA MENSAGEM</div><div className="text-sm whitespace-pre-wrap min-h-16">{campaignBody||"Sua mensagem aparecerá aqui conforme você digita."}</div></div></div>}</div><div className="flex flex-wrap gap-2"><Button onClick={()=>void createCampaign()} disabled={saving}><FileText size={16}/> {editingCampaignId?"Atualizar rascunho":"Salvar rascunho"}</Button>{editingCampaignId&&<Button variant="outline" onClick={()=>{setEditingCampaignId(null);setCampaignName("");setCampaignSubject("");setCampaignPreview("");setCampaignBody("");setCampaignList("");setCampaignScheduledAt("");}}>Cancelar edição</Button>}</div><p className="text-xs text-muted-foreground">O envio fica disponível quando as configurações da conta estiverem concluídas.</p></section>
      <section className="rounded-xl border bg-card p-5 space-y-4"><h2 className="font-semibold text-lg">Suas campanhas</h2>{campaigns.length===0?<div className="py-10 text-center text-muted-foreground"><Mail className="mx-auto mb-2"/><p>Nenhuma campanha criada.</p></div>:campaigns.map(c=><div key={c.id} className="rounded-lg border p-3 space-y-2"><div className="flex justify-between gap-3"><div className="min-w-0"><p className="font-medium truncate">{c.name}</p><p className="text-sm text-muted-foreground truncate">{c.subject||"Sem assunto"}</p></div><span className="text-xs rounded-full bg-muted px-2 py-1 h-fit">{campaignStatus(c.status)}</span></div><div className="flex items-center justify-between text-xs text-muted-foreground"><span>{c.recipient_count} destinatários · {c.delivered_count??0} entregues · {c.opened_count??0} aberturas · {c.clicked_count??0} cliques</span><span>{new Date(c.created_at).toLocaleDateString("pt-BR")}</span></div><div className="flex justify-end gap-2">{(c.status==="draft"||c.status==="ready")&&<Button size="sm" variant="outline" onClick={()=>editCampaign(c)}><Pencil size={14}/> Editar</Button>}<Button size="sm" onClick={()=>void sendCampaign(c.id)} disabled={saving||c.status==="sent"||c.status==="scheduled"||c.status==="sending"||c.status==="failed"}><Send size={14}/> {c.scheduled_at && new Date(c.scheduled_at).getTime()>Date.now() ? "Agendar envio" : "Enviar agora"}</Button><Button size="sm" variant="outline" onClick={()=>void duplicateCampaign(c)} disabled={c.status==="sending"}><Copy size={14}/> Duplicar</Button><Button size="sm" variant="ghost" onClick={()=>void deleteCampaign(c.id)} disabled={c.status==="sending"}><Trash2 size={14}/> Excluir</Button></div></div>)}</section>
    </div>}
    {tab==="contacts"&&<div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_minmax(320px,.8fr)] gap-5">
      <section className="rounded-xl border bg-card p-5 space-y-4"><div className="flex items-center justify-between gap-3"><h2 className="font-semibold text-lg">Seus contatos</h2><Button size="sm" variant="outline" onClick={()=>void load()}><RefreshCw size={14}/> Atualizar</Button></div><div className="grid gap-2 sm:grid-cols-[1fr_180px_220px]"><Input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Buscar por nome, e-mail ou tag"/><Input value={tagFilter} onChange={e=>setTagFilter(e.target.value)} placeholder="Filtrar por tag"/><select className="h-10 rounded-md border bg-background px-2 text-sm" value={selectedList} onChange={e=>setSelectedList(e.target.value)}><option value="">Lista para adicionar/importar</option>{lists.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}</select></div><div className="max-h-[520px] overflow-auto divide-y">{filteredContacts.length===0?<p className="py-8 text-center text-sm text-muted-foreground">Nenhum contato encontrado.</p>:filteredContacts.map(c=><div key={c.id} className="flex items-center justify-between gap-3 py-3"><div className="min-w-0"><p className="font-medium truncate">{c.first_name||c.email}</p><p className="text-sm text-muted-foreground truncate">{c.email}</p>{(c.tags??[]).length>0&&<div className="mt-1 flex flex-wrap gap-1">{c.tags.map(tag=><span key={tag} className="rounded-full bg-muted px-2 py-0.5 text-[11px]">{tag}</span>)}</div>}</div><div className="flex items-center gap-2"><span className={c.consent_status==="subscribed"?"text-xs text-emerald-600":"text-xs text-muted-foreground"}>{c.consent_status==="subscribed"?"Inscrito":"Descadastrado"}</span><Button size="icon" variant="ghost" onClick={()=>void updateContactTags(c)} aria-label="Editar tags do contato"><Pencil size={14}/></Button><Button size="icon" variant="ghost" onClick={()=>void deleteContact(c.id)} aria-label="Excluir contato"><Trash2 size={14}/></Button></div></div>)}</div></section>
      <section className="rounded-xl border bg-card p-5 space-y-4"><h2 className="font-semibold text-lg">Adicionar contato</h2><Input value={contactName} onChange={e=>setContactName(e.target.value)} placeholder="Nome (opcional)"/><Input value={contactEmail} onChange={e=>setContactEmail(e.target.value)} type="email" placeholder="email@exemplo.com"/><Input value={contactTags} onChange={e=>setContactTags(e.target.value)} placeholder="Tags separadas por vírgula (ex.: cliente, vip)"/><label className="text-sm">Adicionar à lista<select className="mt-1 w-full h-10 rounded-md border bg-background px-3" value={selectedList} onChange={e=>setSelectedList(e.target.value)}><option value="">Selecione uma lista</option>{lists.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}</select></label><label className="flex gap-2 text-sm items-start"><input type="checkbox" checked={consentConfirmed} onChange={e=>setConsentConfirmed(e.target.checked)}/>Confirmo que este contato autorizou o recebimento de comunicações por e-mail.</label><Button onClick={()=>void addContact()} disabled={saving}><Plus size={15}/> Adicionar contato</Button><div className="border-t pt-4 space-y-2"><h3 className="font-medium">Importar CSV</h3><p className="text-xs text-muted-foreground">Arquivo com colunas <code>email</code> e, opcionalmente, <code>nome</code>. Até 500 contatos por importação.</p><input ref={fileRef} type="file" accept=".csv,text/csv" onChange={e=>void importCsv(e.target.files?.[0])} className="block w-full text-sm"/><p className="text-xs text-muted-foreground">A confirmação de autorização acima também se aplica à importação. Contatos já descadastrados não são reativados por uma nova importação.</p></div></section>
    </div>}
    {tab==="lists"&&<div className="grid grid-cols-1 xl:grid-cols-[minmax(0,.8fr)_minmax(0,1.2fr)] gap-5"><section className="rounded-xl border bg-card p-5 space-y-3"><h2 className="font-semibold text-lg">Criar lista</h2><Input value={listName} onChange={e=>setListName(e.target.value)} placeholder="Ex.: Clientes, inscritos, leads"/><Textarea rows={3} value={listDescription} onChange={e=>setListDescription(e.target.value)} placeholder="Descrição da lista (opcional)"/><Button onClick={()=>void createList()} disabled={saving}><Plus size={15}/> Criar lista</Button></section><section className="rounded-xl border bg-card p-5 space-y-3"><h2 className="font-semibold text-lg">Suas listas</h2>{lists.length===0?<p className="py-8 text-center text-muted-foreground">Crie sua primeira lista.</p>:lists.map(l=><div key={l.id} className="flex items-center justify-between gap-3 rounded-lg border p-3"><div><p className="font-medium">{l.name}</p><p className="text-xs text-muted-foreground">{l.description||"Sem descrição"}</p></div><span className="text-xs text-muted-foreground">Lista privada</span></div>)}</section></div>}
    </>}
    <div className="flex items-start gap-3 rounded-lg border bg-muted/40 p-4 text-sm"><AlertCircle size={18} className="mt-0.5 shrink-0 text-muted-foreground"/><p><strong>Privacidade:</strong> envie campanhas somente para pessoas que autorizaram receber suas mensagens. Mantenha suas listas atualizadas e respeite os pedidos de descadastro.</p></div>
  </div></WorkspaceShell>;
}
