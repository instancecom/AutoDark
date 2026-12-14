import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Mail, Users, FolderOpen, Plus, Trash2, FileText, RefreshCw, AlertCircle, CheckCircle2, Send, Pencil } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { WorkspaceShell } from "@/components/workspace-shell";
import type { WorkspaceData } from "@/lib/workspace";
import { getEmailCampaignConfig, sendEmailCampaign } from "@/lib/email-campaigns.functions";

type EmailList = { id:string; name:string; description:string; created_at:string };
type Contact = { id:string; email:string; first_name:string; consent_status:string; created_at:string };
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
  const [consentConfirmed,setConsentConfirmed]=useState(false);
  const [campaignName,setCampaignName]=useState("");
  const [campaignSubject,setCampaignSubject]=useState("");
  const [campaignPreview,setCampaignPreview]=useState("");
  const [campaignBody,setCampaignBody]=useState("");
  const [campaignList,setCampaignList]=useState("");\n  const [campaignScheduledAt,setCampaignScheduledAt]=useState("");
  const [editingCampaignId,setEditingCampaignId]=useState<string|null>(null);
  const [saving,setSaving]=useState(false);
  const fileRef=useRef<HTMLInputElement>(null);
  const getConfig=useServerFn(getEmailCampaignConfig);
  const sendCampaignFn=useServerFn(sendEmailCampaign);
  const [providerReady,setProviderReady]=useState(false);
  const [missingConfig,setMissingConfig]=useState<string[]>([]);

  const load=useCallback(async()=>{
    setLoading(true);
    const [l,c,p]=await Promise.all([
      supabase.from("email_lists" as any).select("id,name,description,created_at").order("created_at",{ascending:false}),
      supabase.from("email_contacts" as any).select("id,email,first_name,consent_status,created_at").order("created_at",{ascending:false}).limit(1000),
      supabase.from("email_campaigns" as any).select("id,name,subject,preview_text,body_text,status,recipient_count,accepted_count,delivered_count,opened_count,clicked_count,bounced_count,scheduled_at,created_at,list_id").order("updated_at",{ascending:false}).limit(200),
    ]);
    if(l.error||c.error||p.error){toast.error("Não foi possível carregar os dados de e-mail. Confira se a migration 0015 foi aplicada.");}
    setLists((l.data??[]) as EmailList[]);setContacts((c.data??[]) as Contact[]);setCampaigns((p.data??[]) as Campaign[]);setLoading(false);
  },[]);
  useEffect(()=>{void load();void getConfig().then(result=>{setProviderReady(result.ready);setMissingConfig(result.missing);}).catch(()=>setProviderReady(false));},[load,getConfig]);

  const activeContacts=contacts.filter(c=>c.consent_status==="subscribed").length;
  const filteredContacts=useMemo(()=>contacts.filter(c=>(c.email+" "+c.first_name).toLowerCase().includes(search.toLowerCase())),[contacts,search]);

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
      const {data:created,error}=await supabase.from("email_contacts" as any).insert({user_id:data.userId,email,normalized_email:email,first_name:contactName.trim(),consent_status:"subscribed",consented_at:new Date().toISOString(),source:"manual"}).select("id").single();
      if(error){toast.error("Não foi possível cadastrar o contato.");setSaving(false);return;}contactId=created.id;
    }
    const {error}=await supabase.from("email_list_contacts" as any).upsert({user_id:data.userId,list_id:selectedList,contact_id:contactId},{onConflict:"user_id,list_id,contact_id",ignoreDuplicates:true});
    if(error)toast.error("Contato salvo, mas não foi possível vinculá-lo à lista.");else{toast.success("Contato adicionado.");setContactEmail("");setContactName("");setConsentConfirmed(false);await load();}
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
  function editCampaign(campaign:Campaign){setEditingCampaignId(campaign.id);setCampaignName(campaign.name);setCampaignSubject(campaign.subject);setCampaignPreview(campaign.preview_text);setCampaignBody(campaign.body_text);setCampaignList(campaign.list_id??"");setCampaignScheduledAt(campaign.scheduled_at ? new Date(campaign.scheduled_at).toISOString().slice(0,16) : "");setTab("campaigns");window.scrollTo({top:0,behavior:"smooth"});}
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
    <div className="page-heading flex flex-wrap items-start justify-between gap-4"><div><p className="eyebrow">FUNÇÕES GERAIS</p><h1>Campanhas de e-mail</h1><p className="subtitle">Organize seus contatos e prepare campanhas para sua própria audiência.</p></div><Button onClick={()=>setTab("campaigns")}><Plus size={16}/> Nova campanha</Button></div>
    <div className="rounded-xl border bg-card p-4 flex items-start gap-3"><div className="rounded-lg bg-muted p-2"><Mail size={18}/></div><div className="min-w-0 flex-1"><p className="font-medium">Provedor de envio: Resend</p>{providerReady?<p className="text-sm text-emerald-600 flex items-center gap-1"><CheckCircle2 size={14}/> Configuração encontrada. O envio está habilitado.</p>:<><p className="text-sm text-muted-foreground">O cadastro e a preparação já funcionam. Para liberar disparos, configure as variáveis no ambiente do servidor:</p><p className="mt-1 text-xs font-mono break-words">{missingConfig.join(" · ")||"Verifique as variáveis do servidor"}</p></>}</div></div>
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
      <div className="rounded-xl border bg-card p-4"><div className="flex items-center gap-2 text-muted-foreground"><Users size={17}/> Contatos cadastrados</div><p className="mt-2 text-3xl font-semibold">{contacts.length}</p><p className="text-xs text-muted-foreground">{activeContacts} com consentimento ativo</p></div>
      <div className="rounded-xl border bg-card p-4"><div className="flex items-center gap-2 text-muted-foreground"><FolderOpen size={17}/> Listas</div><p className="mt-2 text-3xl font-semibold">{lists.length}</p><p className="text-xs text-muted-foreground">Audiências separadas</p></div>
      <div className="rounded-xl border bg-card p-4"><div className="flex items-center gap-2 text-muted-foreground"><Mail size={17}/> Campanhas</div><p className="mt-2 text-3xl font-semibold">{campaigns.length}</p><p className="text-xs text-muted-foreground">Rascunhos e histórico</p></div>
    </div>
    <div className="flex flex-wrap gap-2 border-b pb-3">{([{id:"campaigns",label:"Campanhas",icon:Mail},{id:"contacts",label:"Contatos",icon:Users},{id:"lists",label:"Listas",icon:FolderOpen}] as const).map(item=><Button key={item.id} size="sm" variant={tab===item.id?"default":"outline"} onClick={()=>setTab(item.id)}><item.icon size={15}/>{item.label}</Button>)}</div>
    {loading?<p className="py-12 text-center text-muted-foreground">Carregando central de e-mail…</p>:<>
    {tab==="campaigns"&&<div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.1fr)_minmax(320px,.9fr)] gap-5">
      <section className="rounded-xl border bg-card p-5 space-y-4"><h2 className="font-semibold text-lg">{editingCampaignId?"Editar rascunho":"Criar campanha"}</h2><div className="space-y-1"><label className="text-sm font-medium">Nome interno</label><Input value={campaignName} onChange={e=>setCampaignName(e.target.value)} placeholder="Ex.: Novidades da semana"/></div><div className="space-y-1"><label className="text-sm font-medium">Lista de destinatários</label><select className="w-full h-10 rounded-md border bg-background px-3 text-sm" value={campaignList} onChange={e=>setCampaignList(e.target.value)}><option value="">Selecione uma lista</option>{lists.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}</select></div><div className="space-y-1"><label className="text-sm font-medium">Assunto do e-mail</label><Input value={campaignSubject} onChange={e=>setCampaignSubject(e.target.value)} maxLength={180} placeholder="O assunto que aparecerá na caixa de entrada"/></div><div className="space-y-1"><label className="text-sm font-medium">Prévia (opcional)</label><Input value={campaignPreview} onChange={e=>setCampaignPreview(e.target.value)} maxLength={180} placeholder="Texto exibido ao lado do assunto"/></div><div className="space-y-1"><label className="text-sm font-medium">Agendar envio (opcional)</label><Input type="datetime-local" value={campaignScheduledAt} onChange={e=>setCampaignScheduledAt(e.target.value)}/><p className="text-xs text-muted-foreground">Se deixar em branco, o envio será imediato. O horário será processado pelo Resend.</p></div><div className="space-y-1"><label className="text-sm font-medium">Mensagem</label><Textarea value={campaignBody} onChange={e=>setCampaignBody(e.target.value)} rows={8} placeholder="Escreva o conteúdo da sua campanha…"/></div><div className="flex flex-wrap gap-2"><Button onClick={()=>void createCampaign()} disabled={saving}><FileText size={16}/> {editingCampaignId?"Atualizar rascunho":"Salvar rascunho"}</Button>{editingCampaignId&&<Button variant="outline" onClick={()=>{setEditingCampaignId(null);setCampaignName("");setCampaignSubject("");setCampaignPreview("");setCampaignBody("");setCampaignList("");setCampaignScheduledAt("");}}>Cancelar edição</Button>}</div><p className="text-xs text-muted-foreground">O envio imediato fica disponível quando o Resend, o domínio remetente e o link de descadastro estiverem configurados.</p></section>
      <section className="rounded-xl border bg-card p-5 space-y-4"><h2 className="font-semibold text-lg">Suas campanhas</h2>{campaigns.length===0?<div className="py-10 text-center text-muted-foreground"><Mail className="mx-auto mb-2"/><p>Nenhuma campanha criada.</p></div>:campaigns.map(c=><div key={c.id} className="rounded-lg border p-3 space-y-2"><div className="flex justify-between gap-3"><div className="min-w-0"><p className="font-medium truncate">{c.name}</p><p className="text-sm text-muted-foreground truncate">{c.subject||"Sem assunto"}</p></div><span className="text-xs rounded-full bg-muted px-2 py-1 h-fit">{campaignStatus(c.status)}</span></div><div className="flex items-center justify-between text-xs text-muted-foreground"><span>{c.recipient_count} destinatários · {c.delivered_count??0} entregues · {c.opened_count??0} aberturas · {c.clicked_count??0} cliques</span><span>{new Date(c.created_at).toLocaleDateString("pt-BR")}</span></div><div className="flex justify-end gap-2">{(c.status==="draft"||c.status==="ready")&&<Button size="sm" variant="outline" onClick={()=>editCampaign(c)}><Pencil size={14}/> Editar</Button>}<Button size="sm" onClick={()=>void sendCampaign(c.id)} disabled={!providerReady||saving||c.status==="sent"||c.status==="scheduled"||c.status==="sending"||c.status==="failed"}><Send size={14}/> {c.scheduled_at && new Date(c.scheduled_at).getTime()>Date.now() ? "Agendar envio" : "Enviar agora"}</Button><Button size="sm" variant="ghost" onClick={()=>void deleteCampaign(c.id)} disabled={c.status==="sending"}><Trash2 size={14}/> Excluir</Button></div></div>)}</section>
    </div>}
    {tab==="contacts"&&<div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_minmax(320px,.8fr)] gap-5">
      <section className="rounded-xl border bg-card p-5 space-y-4"><div className="flex items-center justify-between gap-3"><h2 className="font-semibold text-lg">Seus contatos</h2><Button size="sm" variant="outline" onClick={()=>void load()}><RefreshCw size={14}/> Atualizar</Button></div><div className="flex gap-2"><Input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Buscar por nome ou e-mail"/><select className="h-10 rounded-md border bg-background px-2 text-sm" value={selectedList} onChange={e=>setSelectedList(e.target.value)}><option value="">Lista para adicionar/importar</option>{lists.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}</select></div><div className="max-h-[520px] overflow-auto divide-y">{filteredContacts.length===0?<p className="py-8 text-center text-sm text-muted-foreground">Nenhum contato encontrado.</p>:filteredContacts.map(c=><div key={c.id} className="flex items-center justify-between gap-3 py-3"><div className="min-w-0"><p className="font-medium truncate">{c.first_name||c.email}</p><p className="text-sm text-muted-foreground truncate">{c.email}</p></div><div className="flex items-center gap-2"><span className={c.consent_status==="subscribed"?"text-xs text-emerald-600":"text-xs text-muted-foreground"}>{c.consent_status==="subscribed"?"Inscrito":"Descadastrado"}</span><Button size="icon" variant="ghost" onClick={()=>void deleteContact(c.id)} aria-label="Excluir contato"><Trash2 size={14}/></Button></div></div>)}</div></section>
      <section className="rounded-xl border bg-card p-5 space-y-4"><h2 className="font-semibold text-lg">Adicionar contato</h2><Input value={contactName} onChange={e=>setContactName(e.target.value)} placeholder="Nome (opcional)"/><Input value={contactEmail} onChange={e=>setContactEmail(e.target.value)} type="email" placeholder="email@exemplo.com"/><label className="text-sm">Adicionar à lista<select className="mt-1 w-full h-10 rounded-md border bg-background px-3" value={selectedList} onChange={e=>setSelectedList(e.target.value)}><option value="">Selecione uma lista</option>{lists.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}</select></label><label className="flex gap-2 text-sm items-start"><input type="checkbox" checked={consentConfirmed} onChange={e=>setConsentConfirmed(e.target.checked)}/>Confirmo que este contato autorizou o recebimento de comunicações por e-mail.</label><Button onClick={()=>void addContact()} disabled={saving}><Plus size={15}/> Adicionar contato</Button><div className="border-t pt-4 space-y-2"><h3 className="font-medium">Importar CSV</h3><p className="text-xs text-muted-foreground">Arquivo com colunas <code>email</code> e, opcionalmente, <code>nome</code>. Até 500 contatos por importação.</p><input ref={fileRef} type="file" accept=".csv,text/csv" onChange={e=>void importCsv(e.target.files?.[0])} className="block w-full text-sm"/><p className="text-xs text-muted-foreground">A confirmação de autorização acima também se aplica à importação. Contatos já descadastrados não são reativados por uma nova importação.</p></div></section>
    </div>}
    {tab==="lists"&&<div className="grid grid-cols-1 xl:grid-cols-[minmax(0,.8fr)_minmax(0,1.2fr)] gap-5"><section className="rounded-xl border bg-card p-5 space-y-3"><h2 className="font-semibold text-lg">Criar lista</h2><Input value={listName} onChange={e=>setListName(e.target.value)} placeholder="Ex.: Clientes, inscritos, leads"/><Textarea rows={3} value={listDescription} onChange={e=>setListDescription(e.target.value)} placeholder="Descrição da lista (opcional)"/><Button onClick={()=>void createList()} disabled={saving}><Plus size={15}/> Criar lista</Button></section><section className="rounded-xl border bg-card p-5 space-y-3"><h2 className="font-semibold text-lg">Suas listas</h2>{lists.length===0?<p className="py-8 text-center text-muted-foreground">Crie sua primeira lista.</p>:lists.map(l=><div key={l.id} className="flex items-center justify-between gap-3 rounded-lg border p-3"><div><p className="font-medium">{l.name}</p><p className="text-xs text-muted-foreground">{l.description||"Sem descrição"}</p></div><span className="text-xs text-muted-foreground">Lista privada</span></div>)}</section></div>}
    </>}
    <div className="flex items-start gap-3 rounded-lg border bg-muted/40 p-4 text-sm"><AlertCircle size={18} className="mt-0.5 shrink-0 text-muted-foreground"/><p><strong>Privacidade e entregabilidade:</strong> suas listas são privadas. Cadastre somente pessoas que autorizaram receber mensagens. Não importe listas compradas ou coletadas sem consentimento. O envio usa o Resend, envia apenas contatos inscritos e inclui um link individual de descadastro. O disparo só fica habilitado após configurar as credenciais do servidor e aplicar a migration 0015. Para atualizar entregas, aberturas e cliques, configure no Resend o webhook <code>https://autodarkia.lovable.app/api/public/resend/webhook</code>, salve a chave de assinatura como <code>RESEND_WEBHOOK_SECRET</code> no Lovable Cloud e habilite Open Tracking e Click Tracking nas configurações do domínio remetente.</p></div>
  </div></WorkspaceShell>;
}
