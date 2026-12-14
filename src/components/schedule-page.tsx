import { useEffect, useMemo, useState } from "react";
import { useRouter } from "@tanstack/react-router";
import { Plus, X, Pause, Play, Clock, ChevronLeft, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useServerFn } from "@tanstack/react-start";
import { setInstagramChannelPaused } from "@/lib/channel.functions";
import { supabase } from "@/integrations/supabase/client";
import type { WorkspaceData } from "@/lib/workspace";
import { WorkspaceShell } from "./workspace-shell";

const weekdays = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
const shortWeekdays = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const publicationLabels: Record<string, string> = { waiting: "Aguardando", processing: "Processando", published: "Publicado", failed: "Falhou", cancelled: "Cancelado" };
const dateKey = (date: Date, timezone: string) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);

export function SchedulePage({ data }: { data: WorkspaceData }) {
  const router = useRouter();
  const [day, setDay] = useState<number | null>(null);
  const [time, setTime] = useState("10:00");
  const [busy, setBusy] = useState(false);
  const [weekOffset, setWeekOffset] = useState(0);
  const [view, setView] = useState<"calendar" | "list">("calendar");
  const [telegramPublications, setTelegramPublications] = useState<Array<{ id: string; scheduled_at: string; status: string; destination_id: string }>>([]);
  const [telegramDestinations, setTelegramDestinations] = useState<Array<{ id: string; title: string }>>([]);
  const [emailCampaigns, setEmailCampaigns] = useState<Array<{id:string;name:string;subject:string;status:string;scheduled_at:string|null;recipient_count:number}>>([]);
  const [youtubePublications, setYoutubePublications] = useState<Array<{id:string;title:string;format:string;status:string;scheduled_at:string|null}>>([]);
  const [networkFilter, setNetworkFilter] = useState<"all"|"instagram"|"youtube"|"telegram"|"email">("all");
  useEffect(() => {
    let active = true;
    void Promise.all([
      supabase.from("telegram_publications" as any).select("id,scheduled_at,status,destination_id").order("scheduled_at").limit(200),
      supabase.from("telegram_destinations" as any).select("id,title"),
      supabase.from("email_campaigns" as any).select("id,name,subject,status,scheduled_at,recipient_count").not("scheduled_at","is",null).order("scheduled_at").limit(200),
      supabase.from("youtube_publications" as any).select("id,title,format,status,scheduled_at").not("scheduled_at","is",null).order("scheduled_at").limit(200),
    ]).then(([publications, destinations, campaigns, youtube]) => {
      if (!active) return;
      if (publications.error) toast.error("Não foi possível carregar os agendamentos do Telegram.");
      else setTelegramPublications((publications.data ?? []) as typeof telegramPublications);
      if (!destinations.error) setTelegramDestinations((destinations.data ?? []) as typeof telegramDestinations);
      if (!campaigns.error) setEmailCampaigns((campaigns.data ?? []) as typeof emailCampaigns);
      if (!youtube.error) setYoutubePublications((youtube.data ?? []) as typeof youtubePublications);
    });
    return () => { active = false; };
  }, []);
  const timezone = data.profile?.timezone ?? "America/Sao_Paulo";
  const profilePlan = data.profile as (NonNullable<typeof data.profile> & { plan?: string; subscription_status?: string }) | null;
  const hasCompletePlan = profilePlan?.plan === "complete" && ["active", "trialing"].includes(profilePlan.subscription_status ?? "");
  const setPaused = useServerFn(setInstagramChannelPaused);
  const weekDays = useMemo(() => {
    const today = new Date();
    const monday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7) + weekOffset * 7);
    return Array.from({ length: 7 }, (_, index) => {
      const date = new Date(monday);
      date.setDate(monday.getDate() + index);
      return date;
    });
  }, [weekOffset]);
  const startLabel = weekDays[0]?.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" }) ?? "";
  const endLabel = weekDays[6]?.toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" }) ?? "";
  async function add() {
    if (day === null || !data.channelId || activeAccount?.status !== "connected") return;
    setBusy(true);
    const { error } = await supabase.from("weekly_slots" as any).insert({ user_id: data.userId, channel_id: data.channelId, day, time });
    if (error) toast.error("Esse horário já existe ou não pôde ser salvo.");
    else { toast.success("Horário salvo."); setDay(null); await router.invalidate(); }
    setBusy(false);
  }
  async function remove(id: string) {
    const { error } = await supabase.from("weekly_slots").delete().eq("id", id);
    if (error) toast.error("Não foi possível remover.");
    else await router.invalidate();
  }
  const activeAccount = data.accounts.find((account) => account.id === data.channelId);
  async function pause() {
    if (!data.channelId) return;
    try {
      await setPaused({ data: { channelId: data.channelId, paused: !activeAccount?.paused } });
      toast.success(activeAccount?.paused ? "Programação retomada neste canal." : "Programação pausada neste canal.");
      await router.invalidate();
    } catch { toast.error("Não foi possível alterar a programação."); }
  }
  const unifiedPublications = [
    ...data.publications.map((publication) => ({ id: publication.id, scheduled_at: publication.scheduled_at, status: publication.status, platform: "instagram", destination: "Instagram" })),
    ...telegramPublications.map((publication) => ({ id: publication.id, scheduled_at: publication.scheduled_at, status: publication.status === "queued" ? "waiting" : publication.status, platform: "telegram", destination: telegramDestinations.find((item) => item.id === publication.destination_id)?.title ?? "Destino Telegram" })),
    ...emailCampaigns.filter((campaign) => campaign.scheduled_at && ["scheduled","draft","ready"].includes(campaign.status)).map((campaign) => ({ id: campaign.id, scheduled_at: campaign.scheduled_at!, status: campaign.status === "scheduled" ? "waiting" : campaign.status, platform: "email", destination: campaign.name, subject: campaign.subject, recipient_count: campaign.recipient_count })),
    ...youtubePublications.filter((publication) => publication.scheduled_at && publication.status === "scheduled").map((publication) => ({ id: publication.id, scheduled_at: publication.scheduled_at!, status: "waiting", platform: "youtube", destination: publication.title, format: publication.format })),
  ];
  const visiblePublications = networkFilter === "all" ? unifiedPublications : unifiedPublications.filter((publication) => publication.platform === networkFilter);
  const scheduledByDate = new Map<string, typeof visiblePublications>();
  for (const publication of visiblePublications) {
    const key = dateKey(new Date(publication.scheduled_at), timezone);
    scheduledByDate.set(key, [...(scheduledByDate.get(key) ?? []), publication]);
  }
  const todayKey = dateKey(new Date(), timezone);
  return (
    <WorkspaceShell data={data}>
      <div className="page-heading">
        <div><h1>Agendamento<span className="text-primary">.</span></h1><p className="subtitle">Calendário único do Instagram, YouTube, Telegram e campanhas de e-mail.</p>{!hasCompletePlan && <p className="text-xs text-muted-foreground mt-2">No Free, os horários servem para planejamento. A publicação automática é liberada no plano Completo.</p>}</div>
        <Button variant="outline" onClick={pause} disabled={!activeAccount || activeAccount.status !== "connected"}>{activeAccount?.paused ? <Play /> : <Pause />}{activeAccount?.paused ? "Retomar Instagram" : "Pausar Instagram"}</Button>
      </div>
      <div className="flex flex-wrap gap-3 items-center justify-between border-y border-border py-5 mb-5">
        <div className="flex gap-3 items-center"><Clock size={18} className="text-primary" /><div><div className="text-xs font-semibold">{timezone}</div><p className="subtitle">{data.slots.length} horários recorrentes do Instagram · {unifiedPublications.length} itens programados nas suas redes</p></div></div>
        <div className="flex flex-wrap gap-2 items-center">
          <select aria-label="Filtrar por rede" className="rounded-lg border border-input bg-background px-3 py-2 text-sm" value={networkFilter} onChange={(event) => setNetworkFilter(event.target.value as typeof networkFilter)}><option value="all">Todas as redes</option><option value="instagram">Instagram</option><option value="youtube">YouTube</option><option value="telegram">Telegram</option><option value="email">E-mail</option></select>
          <div className="view-toggle"><button type="button" className={view === "calendar" ? "active" : ""} onClick={() => setView("calendar")}>Calendário</button><button type="button" className={view === "list" ? "active" : ""} onClick={() => setView("list")}>Lista</button></div>
          <Button size="sm" onClick={() => setDay(1)} disabled={!activeAccount || activeAccount.status !== "connected"}><Plus /> Novo horário</Button>
        </div>
      </div>
      <div className="calendar-toolbar">
        <div className="flex items-center gap-2"><Button variant="ghost" size="icon" aria-label="Semana anterior" onClick={() => setWeekOffset((v) => v - 1)}><ChevronLeft /></Button><Button variant="ghost" size="icon" aria-label="Próxima semana" onClick={() => setWeekOffset((v) => v + 1)}><ChevronRight /></Button><strong>{startLabel} — {endLabel}</strong></div>
        <Button variant="ghost" size="sm" onClick={() => setWeekOffset(0)}>Hoje</Button>
      </div>
      {view === "calendar" ? (
        <div className="schedule-calendar">
          {weekDays.map((date) => {
            const weekday = date.getDay();
            const slots = data.slots.filter((slot) => slot.day === weekday).sort((a, b) => a.time.localeCompare(b.time));
            const publications = scheduledByDate.get(dateKey(date, timezone)) ?? [];
            const isToday = dateKey(date, timezone) === todayKey;
            return <section className={`schedule-day ${isToday ? "today" : ""}`} key={date.toISOString()}>
              <header><span>{shortWeekdays[weekday]}</span><strong>{date.getDate()}</strong></header>
              <div className="schedule-day-content">
                {slots.map((slot) => <div className="calendar-slot" key={slot.id}><Clock size={12}/><span>{slot.time.slice(0,5)}</span><button type="button" aria-label={`Remover horário ${slot.time}`} onClick={() => remove(slot.id)}><X size={12}/></button></div>)}
                {publications.map((publication) => <div className={`calendar-publication status-${publication.status}`} key={publication.id}><span>{new Date(publication.scheduled_at).toLocaleTimeString("pt-BR", { timeZone: timezone, hour: "2-digit", minute: "2-digit" })}</span><strong>{publication.platform === "instagram" ? "Instagram" : publication.platform === "youtube" ? `YouTube · ${publication.destination}` : publication.platform === "telegram" ? `Telegram · ${publication.destination}` : `E-mail · ${publication.destination}`}</strong><small>{publication.platform === "email" ? `${publication.status === "waiting" ? "Agendada" : "Rascunho"} · ${(publication as any).recipient_count ?? 0} destinatários` : publication.platform === "youtube" ? `${(publication as any).format === "short" ? "Short" : "Vídeo normal"} · Aguardando conexão` : publicationLabels[publication.status] ?? publication.status}</small>{publication.platform === "email" && <button type="button" className="mt-1 text-xs underline text-primary" onClick={() => { window.location.href = `/email-campaigns?campaign=${publication.id}`; }}>Abrir campanha</button>}</div>)}
                {!slots.length && !publications.length && <span className="schedule-day-empty">Livre</span>}
              </div>
              <button type="button" className="schedule-add" onClick={() => setDay(weekday)}><Plus size={13}/> Adicionar</button>
            </section>;
          })}
        </div>
      ) : (
        <div className="panel schedule-list">
          {weekDays.map((date) => {
            const weekday = date.getDay();
            const slots = data.slots.filter((slot) => slot.day === weekday).sort((a, b) => a.time.localeCompare(b.time));
            const publications = scheduledByDate.get(dateKey(date, timezone)) ?? [];
            return <div className="slot-row" key={date.toISOString()}><h3>{weekdays[weekday]} <span>{date.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}</span></h3><div className="flex flex-wrap gap-2 flex-1">{slots.map((slot) => <span key={slot.id} className="time-pill">{slot.time.slice(0,5)} · Instagram<Button variant="ghost" size="icon" title={`Remover ${slot.time}`} onClick={() => remove(slot.id)}><X /></Button></span>)}{publications.map((publication) => <span key={publication.id} className="time-pill">{new Date(publication.scheduled_at).toLocaleTimeString("pt-BR", { timeZone: timezone, hour: "2-digit", minute: "2-digit" })} · {publication.platform === "instagram" ? "Instagram" : publication.platform === "youtube" ? `YouTube · ${publication.destination}` : publication.platform === "telegram" ? `Telegram · ${publication.destination}` : `E-mail · ${publication.destination}`}</span>)}{!slots.length && !publications.length && <span className="text-xs text-muted-foreground py-2">Sem agendamentos</span>}</div><Button variant="ghost" size="sm" onClick={() => setDay(weekday)}><Plus /> Horário IG</Button></div>;
          })}
        </div>
      )}
      <p className="subtitle mt-6">Publicações agendadas do Instagram, YouTube, Telegram e campanhas de e-mail aparecem nesta agenda compartilhada. Selecione “Abrir campanha” para revisar ou editar os detalhes. Instagram: grade recorrente e publicações automáticas conforme seu plano. Telegram: mensagens agendadas são enviadas pelo bot quando a integração e o agendador estiverem ativos.</p>
      {day !== null && <div className="fixed inset-0 bg-foreground/40 z-50 flex items-center justify-center p-5" role="dialog" aria-modal="true" aria-label="Adicionar horário"><form className="form-dialog bg-card border border-border rounded-lg p-6 w-full max-w-sm" onSubmit={(e) => { e.preventDefault(); add(); }}><span className="eyebrow">PROGRAMAÇÃO SEMANAL</span><h2 className="text-lg font-bold mt-2 mb-2">Adicionar horário</h2><p className="subtitle mb-5">{weekdays[day]} · Este horário se repetirá toda semana.</p><label className="field">Horário de publicação<input type="time" required value={time} onChange={(e) => setTime(e.target.value)} /></label><div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={() => setDay(null)}>Cancelar</Button><Button type="submit" disabled={busy}>Salvar horário</Button></div></form></div>}
    </WorkspaceShell>
  );
}
