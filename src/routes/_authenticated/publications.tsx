import { useMemo, useState } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { Copy, Search, Send } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { duplicateInstagramPublication } from "@/lib/publication.functions";
import { loadWorkspace, pageHead } from "@/lib/workspace";
import { WorkspaceShell, Empty } from "@/components/workspace-shell";

export const Route = createFileRoute("/_authenticated/publications")({
 validateSearch:(search:Record<string,unknown>)=>({channel:typeof search.channel==="string"?search.channel:undefined}),
 head:()=>pageHead("Publicações","Acompanhe o histórico e os resultados oficiais de suas publicações."),
 loader:({context,location})=>loadWorkspace(context.queryClient,new URLSearchParams(location.searchStr).get("channel")||undefined,"publication-metadata"),
 staleTime:15_000,component:Publications,
});
function Publications(){
 const data=Route.useLoaderData();
 const router=useRouter();
 const duplicate=useServerFn(duplicateInstagramPublication);
 const [duplicating,setDuplicating]=useState<string|null>(null);
 const [status,setStatus]=useState("all"),[platform,setPlatform]=useState("all"),[query,setQuery]=useState(""),[period,setPeriod]=useState("all");
 const filtered=useMemo(()=>data.publications.filter(p=>{
  const matchesStatus=status==="all"||p.status===status;
  const matchesPlatform=platform==="all"||p.platform===platform;
  const video=data.videos.find(v=>v.id===p.video_id);
  const matchesQuery=(p.platform+" "+(video?.name??"")+" "+(p.error??"")).toLowerCase().includes(query.toLowerCase());
  const age=Date.now()-new Date(p.created_at).getTime();
  const matchesPeriod=period==="all"||(period==="7"&&age<=7*86400000)||(period==="30"&&age<=30*86400000);
  return matchesStatus&&matchesPlatform&&matchesQuery&&matchesPeriod;
 }).sort((a,b)=>new Date(b.created_at).getTime()-new Date(a.created_at).getTime()),[data.publications,data.videos,status,platform,query,period]);
 const labels:Record<string,string>={waiting:"Aguardando",processing:"Em processamento",published:"Publicado",failed:"Falhou",cancelled:"Cancelado"};
 async function duplicateItem(publicationId:string){
  const defaultDate=new Date(Date.now()+86400000);defaultDate.setMinutes(0,0,0);
  const localDefault=new Date(defaultDate.getTime()-defaultDate.getTimezoneOffset()*60000).toISOString().slice(0,16);
  const value=window.prompt("Nova data e hora (horário local, AAAA-MM-DDTHH:mm):",localDefault);
  if(!value)return;
  const scheduledAt=new Date(value);
  if(Number.isNaN(scheduledAt.getTime())||scheduledAt.getTime()<=Date.now()){toast.error("Escolha uma data futura válida.");return;}
  setDuplicating(publicationId);
  try{const result=await duplicate({data:{publicationId,scheduledAt:scheduledAt.toISOString()}});if(!result.ok){toast.error(result.error??"Não foi possível duplicar.");return;}toast.success("Agendamento duplicado.");await router.invalidate();}catch{toast.error("Não foi possível duplicar o agendamento.");}finally{setDuplicating(null);}
 }
 return <WorkspaceShell data={data}><div className="page-heading"><div><h1>Publicações<span className="text-primary">.</span></h1><p className="subtitle">Histórico do Instagram com filtros por status, formato, período e conteúdo.</p></div></div>
 <div className="mb-5 grid gap-2 rounded-xl border border-border p-3 sm:grid-cols-2 xl:grid-cols-4">
  <label className="relative"><Search size={15} className="absolute left-3 top-3 text-muted-foreground"/><input className="w-full rounded-lg border border-input bg-background py-2 pl-9 pr-3 text-sm" placeholder="Buscar conteúdo ou erro" value={query} onChange={e=>setQuery(e.target.value)}/></label>
  <select aria-label="Filtrar por status" className="rounded-lg border border-input bg-background p-2 text-sm" value={status} onChange={e=>setStatus(e.target.value)}><option value="all">Todos os status</option><option value="waiting">Aguardando</option><option value="processing">Processando</option><option value="published">Publicados</option><option value="failed">Com falha</option><option value="cancelled">Cancelados</option></select>
  <select aria-label="Filtrar por plataforma" className="rounded-lg border border-input bg-background p-2 text-sm" value={platform} onChange={e=>setPlatform(e.target.value)}><option value="all">Todas as plataformas</option><option value="instagram">Instagram</option><option value="tiktok">TikTok</option><option value="youtube">YouTube</option></select>
  <select aria-label="Filtrar por período" className="rounded-lg border border-input bg-background p-2 text-sm" value={period} onChange={e=>setPeriod(e.target.value)}><option value="all">Todo o período</option><option value="7">Últimos 7 dias</option><option value="30">Últimos 30 dias</option></select>
 </div>
 <div className="mb-3 text-xs text-muted-foreground">{filtered.length} de {data.publications.length} registros</div>
 <div className="panel">{filtered.length?filtered.map(p=><div className="activity-row" key={p.id}><div className="min-w-0"><strong>{p.platform}</strong><p className="subtitle">{new Date(p.scheduled_at).toLocaleString("pt-BR",{timeZone:data.profile?.timezone??"America/Sao_Paulo"})}</p><p className="subtitle truncate">{data.videos.find(v=>v.id===p.video_id)?.name??"Conteúdo removido"}</p>{p.error&&<p className="text-destructive">{p.error}</p>}{p.provider_id&&<p className="subtitle">ID: {p.provider_id}</p>}</div><div className="flex items-center gap-2"><span className="status-pill">{labels[p.status]??p.status}</span><Button size="sm" variant="outline" disabled={duplicating===p.id||p.status==="processing"} onClick={()=>void duplicateItem(p.id)}><Copy size={14}/>{duplicating===p.id?"Duplicando…":"Duplicar"}</Button></div></div>):<Empty icon={Send} title="Nenhuma publicação encontrada" description={data.publications.length?"Altere os filtros para ver outros registros.":"Quando houver publicações, acompanhe os resultados aqui."}/>}</div>
 </WorkspaceShell>;
}
