import { useCallback, useEffect, useState } from "react";
import { CalendarClock, Clock3, Film, Plus, RefreshCw, Trash2, Youtube } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { WorkspaceShell } from "@/components/workspace-shell";
import type { WorkspaceData } from "@/lib/workspace";
import { Button } from "@/components/ui/button";

type YouTubePost = {
  id: string; title: string; description: string; format: "short" | "video";
  visibility: "private" | "unlisted" | "public"; video_url: string | null;
  scheduled_at: string | null; status: "draft" | "scheduled" | "published" | "failed";
  created_at: string;
};

const statusLabel: Record<string, string> = {
  draft: "Rascunho", scheduled: "Agendado · aguardando conexão",
  published: "Publicado", failed: "Falha",
};

export function YouTubePage({ data }: { data: WorkspaceData }) {
  const [posts, setPosts] = useState<YouTubePost[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [format, setFormat] = useState<"short" | "video">("short");
  const [visibility, setVisibility] = useState<"private" | "unlisted" | "public">("private");
  const [videoUrl, setVideoUrl] = useState("");
  const [scheduledAt, setScheduledAt] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    const { data: rows, error } = await supabase.from("youtube_publications" as any)
      .select("id,title,description,format,visibility,video_url,scheduled_at,status,created_at")
      .order("created_at", { ascending: false }).limit(100);
    if (error) toast.error("Não foi possível carregar suas publicações do YouTube.");
    else setPosts((rows ?? []) as YouTubePost[]);
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function save(status: "draft" | "scheduled") {
    if (!title.trim()) { toast.error("Informe o título do vídeo."); return; }
    if (videoUrl.trim() && !/^https:\/\//i.test(videoUrl.trim())) {
      toast.error("O endereço do vídeo precisa começar com https://."); return;
    }
    const date = scheduledAt ? new Date(scheduledAt) : null;
    if (status === "scheduled" && (!date || Number.isNaN(date.getTime()) || date.getTime() <= Date.now())) {
      toast.error("Escolha uma data e horário futuros."); return;
    }
    setSaving(true);
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) { toast.error("Faça login novamente."); setSaving(false); return; }
    const { error } = await supabase.from("youtube_publications" as any).insert({
      user_id: auth.user.id, title: title.trim(), description: description.trim(),
      format, visibility, video_url: videoUrl.trim() || null,
      scheduled_at: status === "scheduled" ? date!.toISOString() : null, status,
    });
    setSaving(false);
    if (error) { toast.error("Não foi possível salvar. Atualize a estrutura da área YouTube e tente novamente."); return; }
    toast.success(status === "draft" ? "Rascunho salvo." : "Agendamento salvo. A publicação será ativada após conectar o YouTube.");
    setTitle(""); setDescription(""); setVideoUrl(""); setScheduledAt(""); setFormat("short"); setVisibility("private");
    await load();
  }

  async function remove(id: string) {
    const { error } = await supabase.from("youtube_publications" as any).delete().eq("id", id);
    if (error) toast.error("Não foi possível remover a publicação.");
    else { toast.success("Publicação removida."); await load(); }
  }

  const shorts = posts.filter(p => p.format === "short").length;
  const longVideos = posts.filter(p => p.format === "video").length;

  return <WorkspaceShell data={data}>
    <div className="mx-auto max-w-6xl space-y-7">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div><span className="eyebrow">REDES</span><h1 className="mt-2 text-3xl font-bold">YouTube</h1><p className="subtitle mt-2">Prepare, organize e agende Shorts e vídeos tradicionais em um só lugar.</p></div>
        <Button variant="outline" onClick={() => void load()} disabled={loading}><RefreshCw size={16}/> Atualizar</Button>
      </header>
      <section className="grid gap-3 sm:grid-cols-3">
        <article className="rounded-xl border bg-card p-4"><div className="flex items-center gap-2 text-muted-foreground"><Youtube size={17}/> Publicações</div><strong className="mt-2 block text-3xl">{posts.length}</strong><p className="text-xs text-muted-foreground">Total de conteúdos preparados</p></article>
        <article className="rounded-xl border bg-card p-4"><div className="flex items-center gap-2 text-muted-foreground"><Film size={17}/> Shorts</div><strong className="mt-2 block text-3xl">{shorts}</strong><p className="text-xs text-muted-foreground">Vídeos verticais curtos</p></article>
        <article className="rounded-xl border bg-card p-4"><div className="flex items-center gap-2 text-muted-foreground"><Clock3 size={17}/> Vídeos normais</div><strong className="mt-2 block text-3xl">{longVideos}</strong><p className="text-xs text-muted-foreground">Conteúdos tradicionais</p></article>
      </section>
      <section className="rounded-xl border bg-card p-5 space-y-4">
        <div><h2 className="text-xl font-semibold">Preparar publicação</h2><p className="subtitle">Escolha o formato e preencha as informações do vídeo.</p></div>
        <div className="grid gap-3 sm:grid-cols-2">
          <button type="button" onClick={() => setFormat("short")} className={`rounded-lg border p-4 text-left transition-colors ${format === "short" ? "border-primary bg-primary/5" : "hover:bg-muted/40"}`}><strong className="block">YouTube Shorts</strong><span className="text-xs text-muted-foreground">Vídeo vertical, pensado para o feed de Shorts.</span></button>
          <button type="button" onClick={() => setFormat("video")} className={`rounded-lg border p-4 text-left transition-colors ${format === "video" ? "border-primary bg-primary/5" : "hover:bg-muted/40"}`}><strong className="block">Vídeo normal</strong><span className="text-xs text-muted-foreground">Publicação tradicional no canal.</span></button>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          <label className="space-y-1 text-sm"><span className="font-medium">Título</span><input className="w-full rounded-lg border border-input bg-background p-3" maxLength={100} value={title} onChange={e => setTitle(e.target.value)} placeholder="Título do vídeo"/></label>
          <label className="space-y-1 text-sm"><span className="font-medium">Visibilidade</span><select className="w-full rounded-lg border border-input bg-background p-3" value={visibility} onChange={e => setVisibility(e.target.value as typeof visibility)}><option value="private">Privado</option><option value="unlisted">Não listado</option><option value="public">Público</option></select></label>
        </div>
        <label className="block space-y-1 text-sm"><span className="font-medium">Descrição</span><textarea className="min-h-28 w-full rounded-lg border border-input bg-background p-3" maxLength={5000} value={description} onChange={e => setDescription(e.target.value)} placeholder="Descrição, links e hashtags…"/></label>
        <label className="block space-y-1 text-sm"><span className="font-medium">Link do arquivo de vídeo (opcional nesta etapa)</span><input type="url" className="w-full rounded-lg border border-input bg-background p-3" value={videoUrl} onChange={e => setVideoUrl(e.target.value)} placeholder="https://…"/><span className="text-xs text-muted-foreground">O envio do arquivo para o YouTube será habilitado após conectar seu canal.</span></label>
        <label className="block max-w-sm space-y-1 text-sm"><span className="font-medium">Agendar para (opcional)</span><input type="datetime-local" className="w-full rounded-lg border border-input bg-background p-3" value={scheduledAt} onChange={e => setScheduledAt(e.target.value)}/></label>
        <div className="flex flex-wrap justify-end gap-2"><Button variant="outline" onClick={() => void save("draft")} disabled={saving}>Salvar rascunho</Button><Button onClick={() => void save("scheduled")} disabled={saving || !scheduledAt}><CalendarClock size={16}/> Salvar agendamento</Button></div>
        <p className="text-xs text-muted-foreground">Os agendamentos ficam preparados. O envio automático será ativado quando a conta do YouTube estiver conectada.</p>
      </section>
      <section className="space-y-3"><div><h2 className="text-xl font-semibold">Suas publicações</h2><p className="subtitle">Acompanhe rascunhos e conteúdos preparados para publicação.</p></div>
        {loading ? <p className="py-8 text-center text-sm text-muted-foreground">Carregando…</p> : posts.length === 0 ? <div className="rounded-xl border border-dashed p-10 text-center"><Youtube className="mx-auto mb-3 text-muted-foreground"/><strong>Nenhum vídeo preparado</strong><p className="subtitle mt-1">Seus Shorts e vídeos aparecerão aqui.</p></div> : <div className="space-y-2">{posts.map(post => <article key={post.id} className="flex flex-wrap items-center gap-3 rounded-xl border bg-card p-4"><div className="rounded-lg bg-muted p-3">{post.format === "short" ? <Youtube size={20}/> : <Film size={20}/>}</div><div className="min-w-0 flex-1"><strong className="block truncate">{post.title}</strong><p className="text-xs text-muted-foreground">{post.format === "short" ? "Short" : "Vídeo normal"} · {post.visibility === "private" ? "Privado" : post.visibility === "unlisted" ? "Não listado" : "Público"}</p><p className="mt-1 text-xs text-muted-foreground">{post.scheduled_at ? new Date(post.scheduled_at).toLocaleString("pt-BR") : new Date(post.created_at).toLocaleDateString("pt-BR")} · {statusLabel[post.status] ?? post.status}</p></div><Button size="icon" variant="ghost" aria-label={`Remover ${post.title}`} onClick={() => void remove(post.id)}><Trash2 size={16}/></Button></article>)}</div>}
      </section>
      <div className="flex items-start gap-2 rounded-lg border bg-muted/30 p-4 text-xs text-muted-foreground"><CalendarClock size={16} className="mt-0.5 shrink-0"/> A conexão com o canal e a publicação real serão configuradas em uma próxima etapa. Nenhum vídeo será enviado até essa conexão ser ativada.</div>
    </div>
  </WorkspaceShell>;
}
