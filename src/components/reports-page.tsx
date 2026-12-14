import { useEffect, useMemo, useState } from "react";
import { BarChart3, Download, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { OverviewTabs, WorkspaceShell } from "@/components/workspace-shell";
import { supabase } from "@/integrations/supabase/client";
import type { WorkspaceData } from "@/lib/workspace";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

type Row = { id:string; status:string; created_at?:string; scheduled_at?:string };
type Campaign = { id:string; name:string; status:string; recipient_count:number; delivered_count:number; opened_count:number; clicked_count:number; bounced_count:number; created_at:string };
type Destination = { id:string; title:string; chat_id:string };
export function ReportsPage({data}:{data:WorkspaceData}) {
  const [range,setRange]=useState<7|30|90>(30);
  const [instagram,setInstagram]=useState<Row[]>([]);
  const [telegram,setTelegram]=useState<Row[]>([]);
  const [campaigns,setCampaigns]=useState<Campaign[]>([]);
  const [destinations,setDestinations]=useState<Destination[]>([]);
  const [loading,setLoading]=useState(true);
  const load=async()=>{
    setLoading(true);
    const [ig,tg,em,dest]=await Promise.all([
      supabase.from("publications" as any).select("id,status,created_at,scheduled_at").eq("user_id",data.userId),
      supabase.from("telegram_publications" as any).select("id,status,created_at,scheduled_at,destination_id").eq("user_id",data.userId),
      supabase.from("email_campaigns" as any).select("id,name,status,recipient_count,delivered_count,opened_count,clicked_count,bounced_count,created_at").eq("user_id",data.userId).order("created_at",{ascending:false}),
      supabase.from("telegram_destinations" as any).select("id,title,chat_id").eq("user_id",data.userId),
    ]);
    if(ig.error||tg.error||em.error)toast.error("Não foi possível carregar todos os relatórios.");
    setInstagram((ig.data??[]) as Row[]);setTelegram((tg.data??[]) as Row[]);setCampaigns((em.data??[]) as Campaign[]);setDestinations((dest.data??[]) as Destination[]);setLoading(false);
  };
  useEffect(()=>{void load();},[data.userId]);
  const since=Date.now()-range*86400000;
  const inRange=(row:Row)=>new Date(row.created_at??row.scheduled_at??0).getTime()>=since;
  const igRows=instagram.filter(inRange),tgRows=telegram.filter(inRange);
  const emailRows=campaigns.filter(c=>new Date(c.created_at).getTime()>=since);
  const telegramByDestination=destinations.map(d=>{const rows=(tgRows as (Row & {destination_id?:string})[]).filter(row=>row.destination_id===d.id);return {id:d.id,title:d.title,total:rows.length,queued:rows.filter(r=>r.status==="queued"||r.status==="processing").length,published:rows.filter(r=>r.status==="published").length,failed:rows.filter(r=>r.status==="failed").length,cancelled:rows.filter(r=>r.status==="cancelled").length};}).filter(d=>d.total>0).sort((a,b)=>b.total-a.total);
  const delivered=emailRows.reduce((sum,c)=>sum+c.delivered_count,0);
  const opened=emailRows.reduce((sum,c)=>sum+c.opened_count,0);
  const clicked=emailRows.reduce((sum,c)=>sum+c.clicked_count,0);
  const chart=useMemo(()=>Array.from({length:range===7?7:range===30?30:12},(_,i)=>{
    const date=new Date();date.setHours(0,0,0,0);
    if(range===90)date.setDate(date.getDate()-(11-i)*7);else date.setDate(date.getDate()-(range-1-i));
    const count=(rows:Row[])=>rows.filter(r=>{const d=new Date(r.created_at??r.scheduled_at??0);if(range!==90)return d.toDateString()===date.toDateString();const end=new Date(date);end.setDate(end.getDate()+7);return d>=date&&d<end;}).length;
    return {day:range===90?date.toLocaleDateString("pt-BR",{day:"2-digit",month:"2-digit"}):date.toLocaleDateString("pt-BR",{day:"2-digit",month:"2-digit"}),instagram:count(igRows),telegram:count(tgRows)};
  }),[range,instagram,telegram]);
  function exportCsv(){
    const rows=[["Rede","Identificação","Status","Criado em","Destinatários","Entregues","Aberturas","Cliques","Falhas"]];
    igRows.forEach(r=>rows.push(["Instagram",r.id,r.status,r.created_at??"", "", "", "", "", ""]));
    tgRows.forEach(r=>rows.push(["Telegram",r.id,r.status,r.created_at??"", "", "", "", "", ""]));
    emailRows.forEach(c=>rows.push(["E-mail",c.name,c.status,c.created_at,String(c.recipient_count),String(c.delivered_count),String(c.opened_count),String(c.clicked_count),String(c.bounced_count)]));
    const csv=rows.map(row=>row.map(value=>'"'+String(value).replace(/"/g,'""')+'"').join(";")).join("\r\n");
    const url=URL.createObjectURL(new Blob(["\uFEFF"+csv],{type:"text/csv;charset=utf-8"}));
    const a=document.createElement("a");a.href=url;a.download="autodark-relatorio.csv";a.click();URL.revokeObjectURL(url);
  }
  return <WorkspaceShell data={data}><div className="page space-y-6">
    <OverviewTabs active="reports" />
    <header className="page-heading flex flex-wrap items-end justify-between gap-3"><div><p className="eyebrow">DESEMPENHO</p><h1>Relatórios</h1><p className="subtitle">Acompanhe a atividade das suas redes e campanhas em um só lugar.</p></div><div className="flex gap-2"><select aria-label="Período do relatório" className="h-10 rounded-md border bg-background px-3 text-sm" value={range} onChange={e=>setRange(Number(e.target.value) as 7|30|90)}><option value={7}>Últimos 7 dias</option><option value={30}>Últimos 30 dias</option><option value={90}>Últimos 90 dias</option></select><Button variant="outline" onClick={()=>void load()} disabled={loading}><RefreshCw size={15}/> Atualizar</Button><Button variant="outline" onClick={()=>window.print()}>Salvar em PDF</Button><Button onClick={exportCsv}><Download size={15}/> Exportar CSV</Button></div></header>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {[{label:"Publicações Instagram",value:igRows.length},{label:"Mensagens Telegram",value:tgRows.length},{label:"Campanhas de e-mail",value:emailRows.length},{label:"E-mails entregues",value:delivered}].map(item=><div key={item.label} className="rounded-xl border bg-card p-4"><p className="text-sm text-muted-foreground">{item.label}</p><p className="mt-2 text-3xl font-semibold">{loading?"—":item.value}</p></div>)}
    </div>
    <section className="rounded-xl border bg-card p-5 space-y-3"><div><h2 className="font-semibold text-lg flex items-center gap-2"><BarChart3 size={18}/> Atividade por dia</h2><p className="text-sm text-muted-foreground">Volume de publicações registradas no período selecionado.</p></div><div className="h-[300px] w-full">{loading?<p className="py-20 text-center text-muted-foreground">Carregando…</p>:<ResponsiveContainer width="100%" height="100%"><BarChart data={chart}><CartesianGrid strokeDasharray="3 3" vertical={false}/><XAxis dataKey="day" tick={{fontSize:11}}/><YAxis allowDecimals={false}/><Tooltip/><Bar dataKey="instagram" name="Instagram" radius={[4,4,0,0]}/><Bar dataKey="telegram" name="Telegram" radius={[4,4,0,0]}/></BarChart></ResponsiveContainer>}</div></section>
    <section className="rounded-xl border bg-card p-5 space-y-3">
      <div><h2 className="font-semibold text-lg">Telegram por grupo ou canal</h2><p className="text-sm text-muted-foreground">Volume e situação das mensagens em cada destino no período selecionado.</p></div>
      {telegramByDestination.length>0?<div className="divide-y">{telegramByDestination.map(d=><div key={d.id} className="py-3 space-y-2"><div className="flex items-center justify-between gap-3"><strong>{d.title}</strong><span className="text-sm text-muted-foreground">{d.total} mensagens</span></div><div className="flex flex-wrap gap-3 text-xs text-muted-foreground"><span>{d.queued} pendentes</span><span>{d.published} publicadas</span><span>{d.failed} com falha</span><span>{d.cancelled} canceladas</span></div></div>)}</div>:<p className="text-sm text-muted-foreground py-3">Nenhuma mensagem para os destinos neste período.</p>}
    </section>
    <section className="rounded-xl border bg-card p-5 space-y-3"><div><h2 className="font-semibold text-lg">Desempenho das campanhas</h2><p className="text-sm text-muted-foreground">Indicadores acumulados das campanhas criadas no período.</p></div><div className="grid grid-cols-2 sm:grid-cols-4 gap-3">{[{label:"Entregues",value:delivered},{label:"Aberturas",value:opened},{label:"Cliques",value:clicked},{label:"Falhas",value:emailRows.reduce((sum,c)=>sum+c.bounced_count,0)}].map(item=><div key={item.label} className="rounded-lg bg-muted/40 p-3"><p className="text-xs text-muted-foreground">{item.label}</p><p className="text-2xl font-semibold mt-1">{loading?"—":item.value}</p></div>)}</div>{emailRows.length>0&&<div className="divide-y">{emailRows.slice(0,10).map(c=><div key={c.id} className="py-3 flex flex-wrap justify-between gap-2 text-sm"><strong>{c.name}</strong><span className="text-muted-foreground">{c.delivered_count} entregues · {c.opened_count} aberturas · {c.clicked_count} cliques</span></div>)}</div>}{!loading&&emailRows.length===0&&<p className="text-sm text-muted-foreground py-4">Nenhuma campanha criada neste período.</p>}</section>
    <p className="text-xs text-muted-foreground print:hidden">Os números refletem os registros disponíveis na sua conta. Métricas de entrega e engajamento dependem da atualização dos eventos da campanha.</p>
  </div></WorkspaceShell>;
}
