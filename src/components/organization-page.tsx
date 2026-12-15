import { useEffect, useMemo, useState } from "react";
import { useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { cancelInstagramPublications, rescheduleInstagramPublication } from "@/lib/publication.functions";
import { CalendarDays, CheckCircle2, Circle, Eye, Bell, Gauge, FileText, Layers, ArrowRight, X, GripVertical, Plus, Trash2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import type { WorkspaceData } from "@/lib/workspace";
import { OverviewTabs, WorkspaceShell } from "./workspace-shell";

type Tab = "preview" | "bulk" | "calendar" | "drafts" | "usage" | "notifications" | "onboarding";
type TelegramItem = { id: string; scheduled_at: string; status: string; destination_id: string; content?: string };
type Destination = { id: string; title: string };
type Idea = { id: string; title: string; description: string; platform: string; status: string; due_at: string | null; tags: string[] };

const tabs: Array<{ id: Tab; label: string; icon: typeof Eye }> = [
  { id: "preview", label: "Pré-visualização", icon: Eye },
  { id: "bulk", label: "Ações em massa", icon: Layers },
  { id: "calendar", label: "Calendário", icon: CalendarDays },
  { id: "drafts", label: "Rascunhos", icon: FileText },
  { id: "usage", label: "Meu plano", icon: Gauge },
  { id: "notifications", label: "Notificações", icon: Bell },
  { id: "onboarding", label: "Primeiros passos", icon: CheckCircle2 },
];

function captionFor(metadata: unknown) {
  const meta = (metadata ?? {}) as Record<string, any>;
  const item = meta.platforms?.instagram ?? {};
  return [item.title, item.caption, item.hashtags].filter(Boolean).join("\n\n") || String(meta.caption ?? "Nenhuma legenda salva.");
}

export function OrganizationPage({ data }: { data: WorkspaceData }) {
  const router = useRouter();
  const rescheduleInstagram = useServerFn(rescheduleInstagramPublication);
  const cancelInstagram = useServerFn(cancelInstagramPublications);
  const [tab, setTab] = useState<Tab>("preview");
  const [selected, setSelected] = useState<string[]>([]);
  const [telegram, setTelegram] = useState<TelegramItem[]>([]);
  const [destinations, setDestinations] = useState<Destination[]>([]);
  const [ideas, setIdeas] = useState<Idea[]>([]);
  const [loadingExtra, setLoadingExtra] = useState(true);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState("");
  const [draftDescription, setDraftDescription] = useState("");
  const [draftPlatform, setDraftPlatform] = useState("both");
  const [draftDue, setDraftDue] = useState("");
  const [savingDraft, setSavingDraft] = useState(false);
  const [calendarWeek, setCalendarWeek] = useState(0);
  const [apiOverview, setApiOverview] = useState<any>(null);
  const [apiOverviewLoading, setApiOverviewLoading] = useState(false);
  const [apiOverviewError, setApiOverviewError] = useState("");
  const [apiLimitDrafts, setApiLimitDrafts] = useState<Record<string, string>>({});
  const [apiCreditDrafts, setApiCreditDrafts] = useState<Record<string, string>>({});
  const [creditAllowances, setCreditAllowances] = useState<Array<{plan:string;monthly_credits:number}>>([]);
  const [creditAllowanceDrafts, setCreditAllowanceDrafts] = useState<Record<string,string>>({});
  const [apiCostDrafts, setApiCostDrafts] = useState<Record<string, { unitCost: string; budget: string }>>({});

  async function loadExtras() {
    setLoadingExtra(true);
    const [tg, dest, ideaRows] = await Promise.all([
      supabase.from("telegram_publications" as any).select("id,scheduled_at,status,destination_id,content").eq("user_id", data.userId).order("scheduled_at").limit(300),
      supabase.from("telegram_destinations" as any).select("id,title").eq("user_id", data.userId),
      supabase.from("content_ideas" as any).select("id,title,description,platform,status,due_at,tags").eq("user_id", data.userId).order("updated_at", { ascending: false }),
    ]);
    if (tg.error || dest.error || ideaRows.error) toast.error("Algumas informações da central não puderam ser carregadas.");
    setTelegram((tg.data ?? []) as TelegramItem[]);
    setDestinations((dest.data ?? []) as Destination[]);
    setIdeas((ideaRows.data ?? []) as Idea[]);
    setLoadingExtra(false);
  }
  useEffect(() => { void loadExtras(); }, [data.userId]);

  const previewVideo = data.videos.find(v => v.id === previewId) ?? null;
  const previewFrame = previewVideo?.frame_id ? data.frames.find(frame => frame.id === previewVideo.frame_id) : null;
  const queuedInstagram = data.publications.filter(p => ["waiting", "queued", "scheduled", "pending"].includes(p.status));
  const queuedTelegram = telegram.filter(p => ["queued", "waiting", "scheduled", "pending"].includes(p.status));
  const allPending = [...queuedInstagram.map(p => ({ id: p.id, network: "Instagram", scheduled_at: p.scheduled_at, status: p.status, name: data.videos.find(v => v.id === p.video_id)?.name ?? "Publicação" })), ...queuedTelegram.map(p => ({ id: p.id, network: "Telegram", scheduled_at: p.scheduled_at, status: p.status, name: destinations.find(d => d.id === p.destination_id)?.title ?? "Destino Telegram" }))];

  async function cancelSelected() {
    if (!selected.length) return;
    const igIds = selected.filter(id => queuedInstagram.some(p => p.id === id));
    const tgIds = selected.filter(id => queuedTelegram.some(p => p.id === id));
    let failed = false;
    if (igIds.length) { const result = await cancelInstagram({ data: { publicationIds: igIds } }); failed ||= !result.ok; }
    if (tgIds.length) { const r = await supabase.from("telegram_publications" as any).update({ status: "cancelled" }).eq("user_id", data.userId).in("id", tgIds); failed ||= Boolean(r.error); }
    if (failed) toast.error("Não foi possível cancelar todos os itens selecionados.");
    else toast.success("Agendamentos selecionados cancelados.");
    setSelected([]);
    await router.invalidate(); await loadExtras();
  }

  const weekStart = useMemo(() => {
    const d = new Date(); d.setHours(0,0,0,0); d.setDate(d.getDate() - ((d.getDay()+6)%7) + calendarWeek*7); return d;
  }, [calendarWeek]);
  const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(weekStart); d.setDate(d.getDate()+i); return d; });
  function dateKey(d: Date) { return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`; }
  async function movePublication(item: { id: string; network: string; scheduled_at: string }, day: Date) {
    const old = new Date(item.scheduled_at);
    const next = new Date(day); next.setHours(old.getHours(), old.getMinutes(), 0, 0);
    if (next.getTime() <= Date.now()) { toast.error("Escolha um horário futuro."); return; }
    if (item.network === "Instagram") {
      const result = await rescheduleInstagram({ data: { publicationId: item.id, scheduledAt: next.toISOString() } });
      if (!result.ok) { toast.error(result.error ?? "Não foi possível mover o agendamento."); return; }
    } else {
      const { error } = await supabase.from("telegram_publications" as any).update({ scheduled_at: next.toISOString() }).eq("id", item.id).eq("user_id", data.userId).eq("status", "queued");
      if (error) { toast.error("Não foi possível mover a mensagem do Telegram."); return; }
    }
    toast.success("Agendamento atualizado."); await router.invalidate(); await loadExtras();
  }

  async function createDraft() {
    if (!draftTitle.trim() || savingDraft) return;
    setSavingDraft(true);
    const { error } = await supabase.from("content_ideas" as any).insert({ user_id: data.userId, title: draftTitle.trim(), description: draftDescription, platform: draftPlatform, status: "idea", due_at: draftDue ? new Date(draftDue).toISOString() : null });
    if (error) toast.error(error.message.includes("Limite") ? error.message : "Não foi possível salvar o rascunho.");
    else { toast.success("Rascunho criado."); setDraftTitle(""); setDraftDescription(""); setDraftDue(""); await loadExtras(); }
    setSavingDraft(false);
  }
  async function updateIdea(id: string, patch: Partial<Idea>) {
    const { error } = await supabase.from("content_ideas" as any).update(patch).eq("id", id).eq("user_id", data.userId);
    if (error) toast.error("Não foi possível atualizar o rascunho."); else await loadExtras();
  }
  async function deleteIdea(id: string) {
    const { error } = await supabase.from("content_ideas" as any).delete().eq("id", id).eq("user_id", data.userId);
    if (error) toast.error("Não foi possível excluir o rascunho."); else { toast.success("Rascunho excluído."); await loadExtras(); }
  }

  const profile = data.profile as (NonNullable<typeof data.profile> & { plan?: string; subscription_status?: string }) | null;
  const paid = profile?.plan === "complete" && ["active", "trialing"].includes(profile.subscription_status ?? "");
  const admin = Boolean(data.isAdmin);

  useEffect(() => {
    if (!admin || tab !== "usage") return;
    let cancelled = false;
    setApiOverviewLoading(true);
    setApiOverviewError("");
    void supabase.rpc("admin_api_usage_overview" as any).then(async ({ data: overview, error }) => {
      if (cancelled) return;
      if (error) setApiOverviewError("Não foi possível carregar o consumo das APIs.");
      else {
        const [{data: limits}, {data: allowances}] = await Promise.all([
          supabase.from("api_usage_limits" as any).select("provider,feature,plan,monthly_limit,unit,enabled,credit_cost_per_unit"),
          supabase.from("api_credit_plan_allowances" as any).select("plan,monthly_credits").order("plan"),
        ]);
        setApiOverview({...overview,limits:limits??overview?.limits??[]});
        setCreditAllowances((allowances??[]) as Array<{plan:string;monthly_credits:number}>);
      }
      setApiOverviewLoading(false);
    });
    return () => { cancelled = true; };
  }, [admin, tab]);

  async function saveApiLimit(item: any) {
    const key = [item.provider, item.feature, item.plan].join(":");
    const value = Number(apiLimitDrafts[key] ?? item.monthly_limit);
    const creditRate = Number(apiCreditDrafts[key] ?? item.credit_cost_per_unit ?? 0);
    if (!Number.isFinite(value) || value < 0 || !Number.isFinite(creditRate) || creditRate < 0) { toast.error("Informe valores válidos."); return; }
    const { error } = await supabase.from("api_usage_limits" as any)
      .update({ monthly_limit: value, credit_cost_per_unit: creditRate, updated_at: new Date().toISOString() })
      .eq("provider", item.provider).eq("feature", item.feature).eq("plan", item.plan);
    if (error) { toast.error("Não foi possível salvar o limite."); return; }
    toast.success("Limite atualizado.");
    const { data: overview } = await supabase.rpc("admin_api_usage_overview" as any);
    if (overview) setApiOverview(overview);
  }

  async function saveApiCost(item: any) {
    const key = [item.provider, item.feature].join(":");
    const draft = apiCostDrafts[key] ?? { unitCost: String(item.unit_cost_brl), budget: String(item.monthly_budget_brl) };
    const unitCost = Number(draft.unitCost);
    const budget = Number(draft.budget);
    if (!Number.isFinite(unitCost) || unitCost < 0 || !Number.isFinite(budget) || budget < 0) { toast.error("Informe valores válidos."); return; }
    const { error } = await supabase.from("api_cost_settings" as any)
      .update({ unit_cost_brl: unitCost, monthly_budget_brl: budget, updated_at: new Date().toISOString() })
      .eq("provider", item.provider).eq("feature", item.feature);
    if (error) { toast.error("Não foi possível salvar os custos."); return; }
    toast.success("Custos e orçamento atualizados.");
    const { data: overview } = await supabase.rpc("admin_api_usage_overview" as any);
    if (overview) setApiOverview(overview);
  }
  const limits = { videos: paid || admin ? 500 : 20, frames: paid || admin ? Infinity : 1, accounts: paid || admin ? 5 : 1, destinations: paid || admin ? Infinity : 1, queue: paid || admin ? Infinity : 10 };
  const videoCount = data.videos.length;
  const frameCount = data.frames.length;
  const accountCount = data.accounts.filter(a => a.platform === "instagram").length;
  const pendingCount = queuedTelegram.length;
  const usage = [
    { label: "Vídeos neste canal", value: videoCount, limit: limits.videos },
    { label: "Modelos visuais", value: frameCount, limit: limits.frames },
    { label: "Horários recorrentes", value: data.slots.length, limit: paid || admin ? Infinity : 3 },
    { label: "Contas Instagram", value: accountCount, limit: limits.accounts },
    { label: "Destinos Telegram", value: destinations.length, limit: limits.destinations },
    { label: "Fila Telegram", value: pendingCount, limit: limits.queue },
  ];
  const notifications = [
    ...data.publications.filter(p => p.status === "failed").map(p => ({ id: p.id, title: "Publicação do Instagram com falha", detail: data.videos.find(v => v.id === p.video_id)?.name ?? "Conteúdo", date: p.created_at })),
    ...telegram.filter(p => p.status === "failed").map(p => ({ id: p.id, title: "Mensagem do Telegram com falha", detail: destinations.find(d => d.id === p.destination_id)?.title ?? "Destino", date: p.scheduled_at })),
    ...allPending.filter(p => new Date(p.scheduled_at).getTime() > Date.now() && new Date(p.scheduled_at).getTime() - Date.now() < 24*60*60*1000).map(p => ({ id: p.id, title: "Publicação nas próximas 24 horas", detail: `${p.network} · ${p.name}`, date: p.scheduled_at })),
  ].sort((a,b) => new Date(b.date).getTime()-new Date(a.date).getTime());
  const onboarding = [
    { label: "Conectar uma conta do Instagram", done: data.accounts.some(a => a.platform === "instagram" && a.status === "connected"), to: "/settings" },
    { label: "Adicionar vídeos à biblioteca", done: data.videos.length > 0, to: "/videos" },
    { label: "Criar ou importar um modelo visual", done: data.frames.length > 0, to: "/frames" },
    { label: "Preparar a primeira publicação", done: data.videos.some(v => ["customizing","ready","queued"].includes(v.status)), to: "/videos" },
    { label: "Configurar horários recorrentes", done: data.slots.length > 0, to: "/schedule" },
    { label: "Cadastrar um destino do Telegram", done: destinations.length > 0, to: "/telegram" },
  ];
  const doneCount = onboarding.filter(x => x.done).length;

  return <WorkspaceShell data={data}>
    <OverviewTabs active="organization" /><div className="page-heading"><div><h1>Organização<span className="text-primary">.</span></h1><p className="subtitle">Planeje conteúdos, gerencie sua rotina e acompanhe os recursos da sua conta.</p></div><Button variant="outline" onClick={() => void loadExtras()}><RefreshCw size={15}/> Atualizar</Button></div>
    <p className="mb-3 text-xs text-muted-foreground">{loadingExtra ? "Atualizando dados complementares..." : "Dados atualizados."}</p><div className="flex gap-2 overflow-x-auto border-b border-border pb-3 mb-5">{tabs.map(t => <button key={t.id} type="button" onClick={() => setTab(t.id)} className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-sm ${tab===t.id?"bg-primary text-primary-foreground":"bg-muted text-muted-foreground hover:text-foreground"}`}><t.icon size={15}/>{t.label}</button>)}</div>

    {tab === "preview" && <section className="space-y-4"><div><h2 className="text-lg font-semibold">Pré-visualização do conteúdo</h2><p className="subtitle">Confira a mídia e os textos salvos antes de seguir para o agendamento.</p></div>{data.videos.length ? <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{data.videos.map(v => <article key={v.id} className="rounded-xl border border-border overflow-hidden bg-card"><button type="button" onClick={() => setPreviewId(v.id)} className="block w-full text-left"><div className="aspect-[9/12] bg-muted max-h-80 overflow-hidden flex items-center justify-center">{v.media_type === "image" ? <img src={v.url} alt={v.name} className="w-full h-full object-contain"/> : <video src={v.url} muted preload="metadata" className="w-full h-full object-contain"/>}</div><div className="p-3"><strong className="block truncate">{v.name}</strong><p className="subtitle line-clamp-2 mt-1">{captionFor(v.metadata)}</p><span className="text-xs text-primary inline-flex items-center gap-1 mt-2">Abrir prévia <ArrowRight size={13}/></span></div></button></article>)}</div> : <p className="rounded-xl border border-dashed border-border p-8 text-center text-muted-foreground">Adicione vídeos ou imagens à biblioteca para visualizar suas publicações aqui.</p>}</section>}

    {tab === "bulk" && <section className="space-y-4"><div><h2 className="text-lg font-semibold">Ações em massa</h2><p className="subtitle">Selecione vários agendamentos pendentes para cancelar de uma só vez. Publicações concluídas não são alteradas.</p></div><div className="flex flex-wrap items-center justify-between gap-3"><span className="text-sm text-muted-foreground">{selected.length} selecionado(s) · {allPending.length} pendentes</span><div className="flex gap-2"><Button size="sm" variant="outline" onClick={() => setSelected(allPending.map(p=>p.id))}>Selecionar todos</Button><Button size="sm" variant="ghost" onClick={() => setSelected([])}>Limpar</Button><Button size="sm" variant="destructive" disabled={!selected.length} onClick={() => void cancelSelected()}><X size={15}/> Cancelar selecionados</Button></div></div><div className="rounded-xl border border-border divide-y divide-border">{allPending.map(p=><label key={p.id} className="flex items-center gap-3 p-3 cursor-pointer"><input type="checkbox" checked={selected.includes(p.id)} onChange={e=>setSelected(current=>e.target.checked?[...current,p.id]:current.filter(id=>id!==p.id))}/><span className="min-w-0 flex-1"><strong className="block">{p.network} · {p.name}</strong><small className="text-muted-foreground">{new Date(p.scheduled_at).toLocaleString("pt-BR")}</small></span><span className="status-pill">Pendente</span></label>)}{!allPending.length&&<p className="p-6 text-center text-muted-foreground">Não há agendamentos pendentes para gerenciar.</p>}</div></section>}

    {tab === "calendar" && <section className="space-y-4"><div className="flex flex-wrap justify-between gap-3"><div><h2 className="text-lg font-semibold">Calendário com movimentação</h2><p className="subtitle">Arraste um agendamento para outro dia. O horário original será mantido.</p></div><div className="flex gap-2"><Button size="sm" variant="outline" onClick={()=>setCalendarWeek(v=>v-1)}>Semana anterior</Button><Button size="sm" variant="outline" onClick={()=>setCalendarWeek(v=>v+1)}>Próxima semana</Button><Button size="sm" variant="ghost" onClick={()=>setCalendarWeek(0)}>Hoje</Button></div></div><div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-7">{days.map(day=><div key={dateKey(day)} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();const raw=e.dataTransfer.getData("text/plain");const item=allPending.find(p=>p.id===raw);if(item)void movePublication(item,day);}} className="min-h-44 rounded-xl border border-border bg-card p-2"><div className="mb-2 border-b border-border pb-2"><strong className="text-sm">{day.toLocaleDateString("pt-BR",{weekday:"short"})}</strong><span className="block text-xs text-muted-foreground">{day.toLocaleDateString("pt-BR",{day:"2-digit",month:"2-digit"})}</span></div>{allPending.filter(p=>dateKey(new Date(p.scheduled_at))===dateKey(day)).map(p=><div key={p.id} draggable onDragStart={e=>e.dataTransfer.setData("text/plain",p.id)} className="mb-2 cursor-grab rounded-lg bg-muted p-2 text-xs active:cursor-grabbing"><div className="flex items-center gap-1"><GripVertical size={12}/><strong>{p.network}</strong></div><span className="block truncate">{p.name}</span><span className="text-muted-foreground">{new Date(p.scheduled_at).toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"})}</span></div>)}</div>)}</div></section>}

    {tab === "drafts" && <section className="space-y-4"><div><h2 className="text-lg font-semibold">Rascunhos inteligentes</h2><p className="subtitle">Guarde ideias e continue desenvolvendo antes de transformar em publicação.</p></div><div className="grid gap-3 rounded-xl border border-border p-4 md:grid-cols-2"><label className="field">Título<input value={draftTitle} onChange={e=>setDraftTitle(e.target.value)} placeholder="Ex.: Oferta da semana"/></label><label className="field">Plataforma<select value={draftPlatform} onChange={e=>setDraftPlatform(e.target.value)}><option value="both">Instagram e Telegram</option><option value="instagram">Instagram</option><option value="telegram">Telegram</option></select></label><label className="field md:col-span-2">Ideia / conteúdo<textarea rows={3} value={draftDescription} onChange={e=>setDraftDescription(e.target.value)} placeholder="Anote a legenda, roteiro ou detalhes..."/></label><label className="field">Data desejada<input type="datetime-local" value={draftDue} onChange={e=>setDraftDue(e.target.value)}/></label><div className="flex items-end"><Button onClick={()=>void createDraft()} disabled={!draftTitle.trim()||savingDraft}><Plus size={15}/> Salvar rascunho</Button></div></div><div className="grid gap-3 md:grid-cols-2">{ideas.map(idea=><article key={idea.id} className="rounded-xl border border-border p-4"><div className="flex items-start justify-between gap-2"><div><strong>{idea.title}</strong><p className="subtitle mt-1">{idea.platform==="both"?"Instagram e Telegram":idea.platform}</p></div><Button size="icon" variant="ghost" aria-label="Excluir rascunho" onClick={()=>void deleteIdea(idea.id)}><Trash2 size={15}/></Button></div><p className="my-3 whitespace-pre-wrap text-sm">{idea.description||"Sem descrição."}</p><div className="flex flex-wrap items-center gap-2"><select aria-label="Etapa do rascunho" className="rounded-md border border-input bg-background p-2 text-xs" value={idea.status} onChange={e=>void updateIdea(idea.id,{status:e.target.value})}><option value="idea">Ideia</option><option value="production">Em produção</option><option value="ready">Pronto</option><option value="published">Publicado</option></select>{idea.due_at&&<span className="text-xs text-muted-foreground">{new Date(idea.due_at).toLocaleDateString("pt-BR")}</span>}</div></article>)}{!ideas.length&&<p className="text-sm text-muted-foreground">Seus rascunhos aparecerão aqui.</p>}</div></section>}

    {tab === "usage" && <section className="space-y-4"><div><h2 className="text-lg font-semibold">Utilização do plano</h2><p className="subtitle">Acompanhe os recursos utilizados e os limites do seu plano atual.</p></div><div className="rounded-xl border border-border p-4"><div className="flex items-center justify-between"><strong>{admin?"Administrador AutoDark":paid?"Plano Completo":"Plano Free"}</strong><span className="status-pill">{admin?"Acesso total":paid?"Ativo":"Gratuito"}</span></div><p className="subtitle mt-1">{admin?"Acesso liberado a todos os recursos, inclusive futuros.":paid?"Limites ampliados para produção e gerenciamento.":"Faça upgrade para ampliar seus limites."}</p></div><div className="grid gap-3 sm:grid-cols-2">{usage.map(item=><div key={item.label} className="rounded-xl border border-border p-4"><div className="flex justify-between gap-2"><strong className="text-sm">{item.label}</strong><span className="text-sm tabular-nums">{item.value} / {item.limit===Infinity?"∞":item.limit}</span></div><div className="mt-3 h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{width:item.limit===Infinity?"0%":`${Math.min(100,item.value/item.limit*100)}%`}}/></div></div>)}</div>{admin&&<section className="space-y-4 rounded-xl border border-border p-4"><div><h2 className="text-lg font-semibold">Central de consumo de APIs</h2><p className="subtitle">Monitoramento administrativo de custos, cotas e consumo mensal. E-mails transacionais não entram nas cotas.</p></div>{apiOverviewLoading?<p className="text-sm text-muted-foreground">Carregando consumo…</p>:apiOverviewError?<p className="text-sm text-destructive">{apiOverviewError}</p>:apiOverview&&<><div className="grid gap-3 sm:grid-cols-2"><div className="rounded-lg bg-muted p-3"><span className="text-xs text-muted-foreground">Custo estimado neste mês</span><strong className="mt-1 block text-2xl tabular-nums">{Number(apiOverview.total_cost_brl??0).toLocaleString("pt-BR",{style:"currency",currency:"BRL"})}</strong></div><div className="rounded-lg bg-muted p-3"><span className="text-xs text-muted-foreground">Período</span><strong className="mt-1 block text-2xl">{new Date(apiOverview.month+"T12:00:00").toLocaleDateString("pt-BR",{month:"long",year:"numeric"})}</strong></div></div><div className="space-y-2"><h3 className="font-semibold">Consumo por serviço</h3>{(apiOverview.usage??[]).map((item:any)=><div key={item.provider+item.feature} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3 text-sm"><div><strong className="capitalize">{item.provider} · {item.feature.replaceAll("_"," ")}</strong><p className="text-xs text-muted-foreground">{Number(item.users)} usuário(s) · {Number(item.quantity)} {item.unit}</p></div><strong className="tabular-nums">{Number(item.estimated_cost_brl).toLocaleString("pt-BR",{style:"currency",currency:"BRL"})}</strong></div>)}{!(apiOverview.usage??[]).length&&<p className="text-sm text-muted-foreground">Nenhum consumo registrado neste mês.</p>}</div><div className="space-y-2"><h3 className="font-semibold">Limites mensais por plano</h3><p className="text-xs text-muted-foreground">Cada linha também permite definir quantos créditos são consumidos por unidade da função. Para tokens, use uma fração pequena por token.</p>{(apiOverview.limits??[]).map((item:any)=>{const key=[item.provider,item.feature,item.plan].join(":");return <div key={key} className="grid gap-2 rounded-lg border border-border p-3 sm:grid-cols-[1fr_110px_110px_auto] sm:items-center"><div><strong className="text-sm capitalize">{item.provider} · {item.feature.replaceAll("_"," ")}</strong><p className="text-xs text-muted-foreground">{item.plan==="complete"?"Completo":"Free"} · {item.unit}</p></div><input aria-label={"Limite "+key} placeholder="Limite/mês" type="number" min="0" step="1" className="h-9 rounded-md border border-input bg-background px-2 text-sm" value={apiLimitDrafts[key]??String(item.monthly_limit)} onChange={e=>setApiLimitDrafts(v=>({...v,[key]:e.target.value}))}/><input aria-label={"Créditos por unidade "+key} title="Créditos consumidos por unidade desta função" placeholder="Créditos/unid." type="number" min="0" step="0.0001" className="h-9 rounded-md border border-input bg-background px-2 text-sm" value={apiCreditDrafts[key]??String(item.credit_cost_per_unit??0)} onChange={e=>setApiCreditDrafts(v=>({...v,[key]:e.target.value}))}/><Button size="sm" variant="outline" onClick={()=>void saveApiLimit(item)}>Salvar</Button></div>})}</div><div className="space-y-2"><h3 className="font-semibold">Créditos mensais por plano</h3><p className="text-xs text-muted-foreground">Saldo renovado automaticamente no início de cada mês.</p>{creditAllowances.map(item=><div key={item.plan} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-3"><strong className="text-sm">{item.plan==="complete"?"Plano Complete":"Plano Free"}</strong><input aria-label={"Créditos mensais "+item.plan} type="number" min="0" step="100" className="h-9 w-36 rounded-md border border-input bg-background px-2 text-sm" value={creditAllowanceDrafts[item.plan]??String(item.monthly_credits)} onChange={e=>setCreditAllowanceDrafts(v=>({...v,[item.plan]:e.target.value}))}/><Button size="sm" variant="outline" onClick={async()=>{const value=Number(creditAllowanceDrafts[item.plan]??item.monthly_credits);if(!Number.isInteger(value)||value<0){toast.error("Informe uma quantidade válida de créditos.");return;}const {error}=await supabase.from("api_credit_plan_allowances" as any).update({monthly_credits:value,updated_at:new Date().toISOString()}).eq("plan",item.plan);if(error){toast.error("Não foi possível atualizar os créditos do plano.");return;}setCreditAllowances(rows=>rows.map(row=>row.plan===item.plan?{...row,monthly_credits:value}:row));toast.success("Créditos mensais atualizados.");}}>Salvar</Button></div>)}</div><div className="space-y-2"><h3 className="font-semibold">Custos e orçamento por serviço</h3><p className="text-xs text-muted-foreground">Informe o custo em R$ por 1.000 tokens (Groq) ou por unidade nos demais serviços. Orçamento mensal igual a zero significa sem teto global configurado.</p>{(apiOverview.costs??[]).map((item:any)=>{const key=[item.provider,item.feature].join(":");const draft=apiCostDrafts[key]??{unitCost:String(item.unit_cost_brl),budget:String(item.monthly_budget_brl)};const spent=Number((apiOverview.usage??[]).find((entry:any)=>entry.provider===item.provider&&entry.feature===item.feature)?.estimated_cost_brl??0);const budget=Number(draft.budget);const percent=budget>0?spent/budget*100:0;return <div key={key} className="grid gap-2 rounded-lg border border-border p-3 sm:grid-cols-[1fr_auto_110px_110px_auto] sm:items-center"><div><strong className="text-sm capitalize">{item.provider} · {item.feature.replaceAll("_"," ")}</strong><p className={`text-xs ${percent>=100?"text-destructive":percent>=70?"text-amber-600":"text-muted-foreground"}`}>{budget>0?spent.toLocaleString("pt-BR",{style:"currency",currency:"BRL"})+" / "+budget.toLocaleString("pt-BR",{style:"currency",currency:"BRL"})+" · "+(percent>=100?"Teto atingido":percent>=85?"Alerta: 85% do orçamento":percent>=70?"Atenção: 70% do orçamento":Math.round(percent)+"% do orçamento"):"Sem teto configurado"} · Custo por {item.unit}</p></div><input aria-label={"Custo unitário "+key} placeholder={item.unit==="tokens"?"R$/1.000 tokens":"R$/unidade"} type="number" min="0" step="0.000001" className="h-9 rounded-md border border-input bg-background px-2 text-sm" value={draft.unitCost} onChange={e=>setApiCostDrafts(v=>({...v,[key]:{...draft,unitCost:e.target.value}}))}/><input aria-label={"Orçamento mensal "+key} placeholder="Teto R$/mês" type="number" min="0" step="0.01" className="h-9 rounded-md border border-input bg-background px-2 text-sm" value={draft.budget} onChange={e=>setApiCostDrafts(v=>({...v,[key]:{...draft,budget:e.target.value}}))}/><Button size="sm" variant="outline" onClick={()=>void saveApiCost(item)}>Salvar</Button></div>})}</div><div className="space-y-2"><h3 className="font-semibold">Maiores consumidores</h3>{(apiOverview.top_users??[]).map((item:any)=><div key={item.user_id} className="flex justify-between gap-2 border-b border-border py-2 text-xs"><span>{item.user_id.slice(0,8)}… · {item.operations} operações</span><strong>{Number(item.estimated_cost_brl).toLocaleString("pt-BR",{style:"currency",currency:"BRL"})}</strong></div>)}{!(apiOverview.top_users??[]).length&&<p className="text-sm text-muted-foreground">Nenhum consumo registrado neste mês.</p>}</div><div className="space-y-2"><h3 className="font-semibold">Atividade recente</h3>{(apiOverview.recent??[]).slice(0,10).map((item:any,i:number)=><div key={item.user_id+item.created_at+i} className="flex flex-wrap justify-between gap-2 border-b border-border py-2 text-xs"><span>{item.user_id.slice(0,8)}… · {item.provider}/{item.feature} · {item.quantity} {item.unit}</span><span className="text-muted-foreground">{new Date(item.created_at).toLocaleString("pt-BR")}</span></div>)}</div></>}</section>}</section>}

    {tab === "notifications" && <section className="space-y-4"><div><h2 className="text-lg font-semibold">Central de notificações</h2><p className="subtitle">Avisos gerados a partir do histórico e dos agendamentos já registrados.</p></div><div className="rounded-xl border border-border divide-y divide-border">{notifications.map(n=><article key={n.id} className="flex items-start gap-3 p-4"><Bell size={17} className="mt-1 text-primary"/><div className="min-w-0 flex-1"><strong>{n.title}</strong><p className="subtitle">{n.detail}</p><small className="text-muted-foreground">{new Date(n.date).toLocaleString("pt-BR")}</small></div></article>)}{!notifications.length&&<p className="p-6 text-center text-muted-foreground">Tudo em dia. Não há falhas ou agendamentos nas próximas 24 horas.</p>}</div><p className="text-xs text-muted-foreground">Estes avisos são exibidos dentro do AutoDark; notificações push e alertas em segundo plano exigirão uma etapa adicional de infraestrutura.</p></section>}

    {tab === "onboarding" && <section className="space-y-4"><div><h2 className="text-lg font-semibold">Configure seu AutoDark</h2><p className="subtitle">Um roteiro rápido para começar a organizar suas publicações.</p></div><div className="rounded-xl border border-border p-4"><div className="flex justify-between"><strong>Seu progresso</strong><strong>{doneCount}/{onboarding.length}</strong></div><div className="mt-3 h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{width:`${doneCount/onboarding.length*100}%`}}/></div></div><div className="space-y-2">{onboarding.map((item,i)=><a key={item.label} href={item.to} className="flex items-center gap-3 rounded-xl border border-border p-4 hover:bg-muted/50"><span className={item.done?"text-primary":"text-muted-foreground"}>{item.done?<CheckCircle2/>:<Circle/>}</span><span className="flex-1 text-sm font-medium">{item.label}</span><span className="text-xs text-muted-foreground">{item.done?"Concluído":"Acessar"}</span><ArrowRight size={15}/></a>)}</div></section>}

    {previewVideo && <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-3" role="dialog" aria-modal="true" aria-label="Pré-visualização da publicação"><div className="w-full max-w-3xl rounded-xl border border-border bg-card p-4"><div className="mb-3 flex items-center justify-between"><div><strong>{previewVideo.name}</strong><p className="subtitle">Prévia da mídia e legenda cadastrada</p></div><Button variant="ghost" size="icon" onClick={()=>setPreviewId(null)}><X/></Button></div><div className="grid gap-4 md:grid-cols-2"><div className="relative flex max-h-[65vh] items-center justify-center overflow-hidden rounded-lg bg-muted">{previewVideo.media_type==="image"?<img src={previewVideo.url} alt={previewVideo.name} className="max-h-[65vh] w-full object-contain"/>:<video src={previewVideo.url} controls className="max-h-[65vh] w-full object-contain"/>}{previewFrame&&<img src={previewFrame.url} alt="Modelo visual aplicado" className="pointer-events-none absolute inset-0 h-full w-full object-contain"/>}</div><div className="whitespace-pre-wrap text-sm">{captionFor(previewVideo.metadata)}</div></div></div></div>}
  </WorkspaceShell>;
}
