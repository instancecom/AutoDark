import { useCallback, useEffect, useMemo, useState } from "react";
import { Activity, BarChart3, Copy, ExternalLink, Link2, Plus, RefreshCw, Smartphone, Trash2, TrendingUp } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { WorkspaceShell } from "@/components/workspace-shell";
import type { WorkspaceData } from "@/lib/workspace";
import { QrCodesPanel } from "@/components/qr-codes-panel";
import { BioPagesPanel } from "@/components/bio-pages-panel";

type ShortLink = { id:string; code:string; title:string; destination_url:string; variant_b_url:string|null; is_active:boolean; clicks_count:number; created_at:string; last_clicked_at:string|null };
type Click = { id:string; short_link_id:string; variant:"a"|"b"; device_type:string; referrer:string|null; clicked_at:string };
type Tab = "links"|"analytics"|"qr"|"bio";
const cleanCode = (value:string) => value.trim().replace(/[^a-zA-Z0-9_-]/g,"").slice(0,40);
export function LinkShortenerPage({data}:{data:WorkspaceData}){
  const [links,setLinks]=useState<ShortLink[]>([]);
  const [clicks,setClicks]=useState<Click[]>([]);
  const [loading,setLoading]=useState(true);
  const [saving,setSaving]=useState(false);
  const [tab,setTab]=useState<Tab>("links");
  const [showForm,setShowForm]=useState(false);
  const [selected,setSelected]=useState("");
  const [title,setTitle]=useState("");
  const [destination,setDestination]=useState("");
  const [customCode,setCustomCode]=useState("");
  const [variantB,setVariantB]=useState("");
  const [utmSource,setUtmSource]=useState("");
  const [utmMedium,setUtmMedium]=useState("");
  const [utmCampaign,setUtmCampaign]=useState("");
  const origin=typeof window!=="undefined"?window.location.origin:"https://autodarkia.lovable.app";
  const load=useCallback(async()=>{
    setLoading(true);
    const {data:rows,error}=await supabase.from("short_links" as any).select("id,code,title,destination_url,variant_b_url,is_active,clicks_count,created_at,last_clicked_at").order("created_at",{ascending:false});
    if(error)toast.error("Não foi possível carregar seus links.");
    const list=(rows??[]) as ShortLink[];setLinks(list);
    if(list.length){const {data:events}=await supabase.from("short_link_clicks" as any).select("id,short_link_id,variant,device_type,referrer,clicked_at").in("short_link_id",list.map(l=>l.id)).order("clicked_at",{ascending:false}).limit(500);setClicks((events??[]) as Click[]);}else setClicks([]);
    setLoading(false);
  },[]);
  useEffect(()=>{void load();},[load]);
  const selectedLink=links.find(l=>l.id===selected)??links[0];
  const shortUrl=(code:string)=>origin+"/r/"+code;
  const totalClicks=links.reduce((sum,l)=>sum+Number(l.clicks_count||0),0);
  const clicksToday=clicks.filter(c=>new Date(c.clicked_at).toDateString()===new Date().toDateString()).length;
  const topLink=links.reduce<ShortLink|null>((best,l)=>!best||Number(l.clicks_count)>Number(best.clicks_count)?l:best,null);
  const variants=useMemo(()=>selectedLink?clicks.filter(c=>c.short_link_id===selectedLink.id):[],[clicks,selectedLink]);
  function buildDestination(){
    if(!destination.trim())return "";
    try{const url=new URL(destination.trim());if(!["http:","https:"].includes(url.protocol))return "";if(utmSource)url.searchParams.set("utm_source",utmSource);if(utmMedium)url.searchParams.set("utm_medium",utmMedium);if(utmCampaign)url.searchParams.set("utm_campaign",utmCampaign);return url.toString();}catch{return "";}
  }
  async function createLink(){
    const target=buildDestination();const code=cleanCode(customCode)||Math.random().toString(36).slice(2,9);
    if(!target){toast.error("Informe uma URL válida começando com https:// ou http://.");return;}
    if(customCode.trim()&&!/^[a-zA-Z0-9_-]{3,40}$/.test(customCode.trim())){toast.error("O apelido deve ter de 3 a 40 caracteres, sem espaços.");return;}
    let b:string|null=null;
    if(variantB.trim()){try{const parsed=new URL(variantB.trim());if(!["http:","https:"].includes(parsed.protocol))throw new Error();b=parsed.toString();}catch{toast.error("O segundo destino precisa ser uma URL válida.");return;}}
    setSaving(true);const {data:user}=await supabase.auth.getUser();
    const {error}=await supabase.from("short_links" as any).insert({user_id:user.user?.id,code,title:title.trim(),destination_url:target,variant_b_url:b});
    setSaving(false);
    if(error){toast.error(error.code==="23505"?"Esse apelido já está em uso. Escolha outro.":"Não foi possível criar o link.");return;}
    toast.success("Link criado com sucesso.");setTitle("");setDestination("");setCustomCode("");setVariantB("");setUtmSource("");setUtmMedium("");setUtmCampaign("");setShowForm(false);await load();
  }
  async function toggleLink(link:ShortLink){const {error}=await supabase.from("short_links" as any).update({is_active:!link.is_active}).eq("id",link.id);if(error)toast.error("Não foi possível atualizar.");else{toast.success(link.is_active?"Link pausado.":"Link ativado.");await load();}}
  async function deleteLink(link:ShortLink){if(!window.confirm("Excluir este link e seus dados de acesso?"))return;const {error}=await supabase.from("short_links" as any).delete().eq("id",link.id);if(error)toast.error("Não foi possível excluir.");else{toast.success("Link excluído.");if(selected===link.id)setSelected("");await load();}}
  async function copyLink(code:string){try{await navigator.clipboard.writeText(shortUrl(code));toast.success("Link copiado.");}catch{toast.error("Não foi possível copiar automaticamente.");}}
  return <WorkspaceShell data={data}><div className="mx-auto max-w-6xl space-y-6">
    <header className="flex flex-wrap items-end justify-between gap-3"><div><span className="eyebrow">CRESCIMENTO E DESEMPENHO</span><h1 className="mt-2 text-3xl font-bold">Encurtador de links</h1><p className="subtitle mt-2">Links curtos, personalizados e com acompanhamento de acessos.</p></div><Button variant="outline" onClick={()=>void load()} disabled={loading}><RefreshCw size={16}/> Atualizar</Button></header>
    <div className="grid gap-3 sm:grid-cols-3"><article className="rounded-xl border bg-card p-4"><div className="flex items-center gap-2 text-sm text-muted-foreground"><Link2 size={16}/> Links criados</div><p className="mt-2 text-3xl font-bold">{links.length}</p></article><article className="rounded-xl border bg-card p-4"><div className="flex items-center gap-2 text-sm text-muted-foreground"><Activity size={16}/> Acessos registrados</div><p className="mt-2 text-3xl font-bold">{totalClicks}</p><p className="text-xs text-muted-foreground">{clicksToday} hoje, nos últimos 500 eventos carregados</p></article><article className="rounded-xl border bg-card p-4"><div className="flex items-center gap-2 text-sm text-muted-foreground"><TrendingUp size={16}/> Link mais acessado</div><p className="mt-2 truncate text-lg font-semibold">{topLink?.title||topLink?.code||"—"}</p><p className="text-xs text-muted-foreground">{topLink?topLink.clicks_count+" acessos":"Crie seu primeiro link"}</p></article></div>
    <nav className="flex flex-wrap gap-2"><Button size="sm" variant={tab==="links"?"default":"outline"} onClick={()=>setTab("links")}><Link2 size={15}/> Meus links</Button><Button size="sm" variant={tab==="analytics"?"default":"outline"} onClick={()=>setTab("analytics")}><BarChart3 size={15}/> Desempenho</Button><Button size="sm" variant={tab==="qr"?"default":"outline"} onClick={()=>setTab("qr")}><Smartphone size={15}/> QR Codes</Button><Button size="sm" variant={tab==="bio"?"default":"outline"} onClick={()=>setTab("bio")}><Link2 size={15}/> Link na Bio</Button></nav>
    {tab==="links"&&<section className="space-y-4"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-semibold">Seus links</h2><p className="subtitle">Crie URLs curtas para compartilhar em qualquer canal.</p></div><Button onClick={()=>setShowForm(v=>!v)}><Plus size={16}/> Criar link</Button></div>
      {showForm&&<div className="space-y-4 rounded-xl border bg-card p-5"><h3 className="font-semibold">Novo link curto</h3><div className="grid gap-3 sm:grid-cols-2"><label className="space-y-1 text-sm">Nome interno<Input value={title} onChange={e=>setTitle(e.target.value)} placeholder="Ex.: Campanha de dezembro"/></label><label className="space-y-1 text-sm">Final personalizado<Input value={customCode} onChange={e=>setCustomCode(e.target.value)} placeholder="minha-oferta (opcional)"/></label></div><label className="block space-y-1 text-sm">URL de destino<Textarea rows={2} value={destination} onChange={e=>setDestination(e.target.value)} placeholder="https://seusite.com/pagina"/></label><div className="rounded-lg border p-4 space-y-3"><div><strong className="text-sm">Rastreamento de campanha (UTM)</strong><p className="text-xs text-muted-foreground">Adicione parâmetros para identificar a origem dos acessos nas suas ferramentas de análise.</p></div><div className="grid gap-3 sm:grid-cols-3"><label className="text-sm">Origem<Input value={utmSource} onChange={e=>setUtmSource(e.target.value)} placeholder="instagram"/></label><label className="text-sm">Mídia<Input value={utmMedium} onChange={e=>setUtmMedium(e.target.value)} placeholder="social"/></label><label className="text-sm">Campanha<Input value={utmCampaign} onChange={e=>setUtmCampaign(e.target.value)} placeholder="lancamento"/></label></div></div><div className="rounded-lg border border-primary/30 bg-primary/5 p-4 space-y-2"><strong className="text-sm">Diferencial: teste A/B de destino</strong><p className="text-xs text-muted-foreground">Informe uma segunda página. Cada acesso será direcionado aleatoriamente para uma das versões, permitindo comparar os resultados.</p><label className="block space-y-1 text-sm">URL da versão B (opcional)<Input value={variantB} onChange={e=>setVariantB(e.target.value)} placeholder="https://seusite.com/outra-versao"/></label></div><div className="flex justify-end gap-2"><Button variant="outline" onClick={()=>setShowForm(false)}>Cancelar</Button><Button onClick={()=>void createLink()} disabled={saving}>{saving?"Criando…":"Criar link curto"}</Button></div></div>}
      {loading?<p className="py-8 text-center text-muted-foreground">Carregando links…</p>:links.length===0?<div className="rounded-xl border border-dashed p-10 text-center"><Link2 className="mx-auto mb-3"/><strong>Você ainda não criou links</strong><p className="subtitle mt-1">Encurte seu primeiro endereço e acompanhe os acessos.</p></div>:<div className="space-y-2">{links.map(link=><article key={link.id} className="flex flex-wrap items-center gap-3 rounded-xl border bg-card p-4"><div className="min-w-0 flex-1"><strong className="block truncate">{link.title||link.code}</strong><button className="mt-1 text-sm text-primary hover:underline" onClick={()=>void copyLink(link.code)}>{shortUrl(link.code)}</button><p className="mt-1 truncate text-xs text-muted-foreground">{link.destination_url}{link.variant_b_url?" · Teste A/B ativo":""}</p></div><div className="text-right"><strong>{link.clicks_count}</strong><p className="text-xs text-muted-foreground">acessos</p></div><Button size="icon" variant="outline" aria-label="Copiar link" onClick={()=>void copyLink(link.code)}><Copy size={15}/></Button><Button size="icon" variant="outline" aria-label="Abrir destino" onClick={()=>window.open(link.destination_url,"_blank","noopener,noreferrer")}><ExternalLink size={15}/></Button><Button size="sm" variant="outline" onClick={()=>void toggleLink(link)}>{link.is_active?"Pausar":"Ativar"}</Button><Button size="icon" variant="ghost" aria-label="Excluir link" onClick={()=>void deleteLink(link)}><Trash2 size={15}/></Button></article>)}</div>}
    </section>}
    {tab==="qr"&&<QrCodesPanel/>}{tab==="bio"&&<BioPagesPanel/>}{tab==="analytics"&&<section className="grid gap-4 lg:grid-cols-[minmax(220px,0.75fr)_1.25fr]"><div className="space-y-2"><h2 className="text-xl font-semibold">Análise de acessos</h2><p className="subtitle">Veja a distribuição por dispositivo e o desempenho do teste A/B.</p>{links.map(link=><button key={link.id} onClick={()=>setSelected(link.id)} className={`w-full rounded-lg border p-3 text-left ${selectedLink?.id===link.id?"border-primary bg-primary/5":""}`}><strong className="block truncate text-sm">{link.title||link.code}</strong><span className="text-xs text-muted-foreground">{link.clicks_count} acessos</span></button>)}</div><div className="rounded-xl border bg-card p-5 space-y-4">{!selectedLink?<p className="py-10 text-center text-muted-foreground">Crie um link para visualizar os dados.</p>:<><div><strong>{selectedLink.title||selectedLink.code}</strong><p className="text-sm text-muted-foreground">{shortUrl(selectedLink.code)}</p></div><div className="grid grid-cols-2 gap-3"><div className="rounded-lg bg-muted p-3"><p className="text-xs text-muted-foreground">Versão A</p><p className="text-2xl font-bold">{variants.filter(c=>c.variant==="a").length}</p></div><div className="rounded-lg bg-muted p-3"><p className="text-xs text-muted-foreground">Versão B</p><p className="text-2xl font-bold">{variants.filter(c=>c.variant==="b").length}</p></div></div><div className="space-y-2"><strong className="text-sm">Acessos por dispositivo</strong>{(["mobile","desktop","tablet","other"] as const).map(device=>{const count=variants.filter(c=>c.device_type===device).length;const label=device==="mobile"?"Celular":device==="desktop"?"Computador":device==="tablet"?"Tablet":"Outro";return <div key={device}><div className="mb-1 flex justify-between text-xs"><span>{label}</span><span>{count}</span></div><div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{width:variants.length?count/variants.length*100+"%":"0%"}}/></div></div>;})}</div><p className="text-xs text-muted-foreground">Os dados exibidos consideram até 500 acessos recentes por conta. O teste A/B distribui visitas aleatoriamente entre os destinos.</p></>}</div></section>}
    </div></WorkspaceShell>;
}
