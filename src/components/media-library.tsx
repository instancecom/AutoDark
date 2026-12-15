import { useCallback, useEffect, useRef, useState, type ChangeEvent } from "react";
import { useRouter } from "@tanstack/react-router";
import { Upload, Trash2, Scan, Clapperboard, Check, Search, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { validateFrame, validateInstagramImage, validateVideo } from "@/lib/media-rules";
import { videoStatus } from "@/lib/queue";
import { readCaption, saveCaption } from "@/lib/captions";
import { generateCaptionVariations } from "@/lib/caption-ai.functions";
import type { WorkspaceData } from "@/lib/workspace";
import { WorkspaceShell, Empty } from "./workspace-shell";
import { PublicationStudio, type PublicationDesign } from "./publication-studio";
export function MediaLibrary({ data, kind }: { data: WorkspaceData; kind: "videos" | "frames" }) {
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [progress, setProgress] = useState("");
  const [drag, setDrag] = useState(false);
  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState("all");
  const [sortBy, setSortBy] = useState("newest");
  const [selected, setSelected] = useState<string[]>([]);
  const [review, setReview] = useState<string | null>(null);
  const [bulkEditor, setBulkEditor] = useState(false);
  const [busy, setBusy] = useState(false);
  const [trashItems, setTrashItems] = useState<Array<{id:string;name:string;deleted_at:string}>>([]);
  const [trashOpen, setTrashOpen] = useState(false);
  const frames = kind === "frames";
  const profilePlan = data.profile as (NonNullable<typeof data.profile> & { plan?: string; subscription_status?: string }) | null;
  const hasCompletePlan = profilePlan?.plan === "complete" && ["active", "trialing"].includes(profilePlan.subscription_status ?? "");
  const allItems = (frames ? data.frames : data.videos).filter((item:any) => !item.deleted_at);
  const loadTrash = useCallback(async () => {
    let query = supabase.from(kind as any).select("id,name,deleted_at").eq("user_id",data.userId).not("deleted_at","is",null);
    query = data.channelId ? query.eq("channel_id",data.channelId) : query.is("channel_id",null);
    const {data:rows,error} = await query.order("deleted_at",{ascending:false}).limit(100);
    if(error) toast.error("Não foi possível carregar a lixeira.");
    else setTrashItems((rows??[]) as Array<{id:string;name:string;deleted_at:string}>);
  },[kind,data.userId,data.channelId]);
  useEffect(()=>{void loadTrash();},[loadTrash]);
  const sortItems = <T extends { name: string; created_at: string }>(list: T[]) =>
    [...list].sort((a, b) => sortBy === "oldest"
      ? a.created_at.localeCompare(b.created_at)
      : sortBy === "name" ? a.name.localeCompare(b.name, "pt-BR")
      : b.created_at.localeCompare(a.created_at));
  const items = frames
    ? sortItems(allItems.filter((v) => v.name.toLowerCase().includes(search.toLowerCase())))
    : sortItems(allItems
        .filter((v) => v.name.toLowerCase().includes(search.toLowerCase()))
        .filter((v) => filterStatus === "all" ||
          (filterStatus === "queued" && ["imported", "customizing", "review", "approved"].includes(v.status)) ||
          (filterStatus === "published" && v.status === "published") ||
          (filterStatus === "failed" && v.status === "failed") ||
          (filterStatus === "other" && !["imported", "customizing", "review", "approved", "published", "failed"].includes(v.status))));
  async function upload(files: FileList | null) {
    if (!files || busy) return;
    setBusy(true);
    let count = 0;
    for (const file of Array.from(files)) {
      let path: string | null = null;
      try {
        setProgress(`Enviando ${++count} de ${files.length}: ${file.name}`);
        let duration = 0,
          width = 0,
          height = 0;
        let mediaType: "video" | "image" = "video";
        let uploadFile = file;
        if (frames) {
          const url = URL.createObjectURL(file);
          try {
            const image = new Image();
            image.src = url;
            await image.decode();
            width = image.width;
            height = image.height;
            const canvas = document.createElement("canvas");
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext("2d");
            if (!ctx) throw new Error("Não foi possível validar a imagem.");
            ctx.drawImage(image, 0, 0);
            const rgba = ctx.getImageData(0, 0, width, height).data;
            let transparent = false;
            for (let i = 3; i < rgba.length; i += 4)
              if ((rgba[i] ?? 255) < 255) {
                transparent = true;
                break;
              }
            const error = validateFrame(file.type, width, height, transparent);
            if (error) throw new Error(error);
          } finally {
            URL.revokeObjectURL(url);
          }
        } else if (file.type.startsWith("image/")) {
          mediaType = "image";
          const url = URL.createObjectURL(file);
          try {
            const image = new Image();
            image.src = url;
            await image.decode();
            width = image.width;
            height = image.height;
            const error = validateInstagramImage(file, width, height);
            if (error) throw new Error(error);
            // Instagram's publishing API accepts JPEG images. Flatten PNG transparency
            // onto white and convert to JPEG before storing so PNG uploads publish reliably.
            if (file.type === "image/png") {
              const canvas = document.createElement("canvas");
              canvas.width = width;
              canvas.height = height;
              const ctx = canvas.getContext("2d");
              if (!ctx) throw new Error("Não foi possível converter a imagem PNG.");
              ctx.fillStyle = "#ffffff";
              ctx.fillRect(0, 0, width, height);
              ctx.drawImage(image, 0, 0);
              const blob = await new Promise<Blob>((resolve, reject) =>
                canvas.toBlob((value) => value ? resolve(value) : reject(new Error("Não foi possível converter o PNG para JPG.")), "image/jpeg", 0.92),
              );
              uploadFile = new File([blob], file.name.replace(/\.png$/i, ".jpg"), { type: "image/jpeg" });
            }
          } finally {
            URL.revokeObjectURL(url);
          }
        } else {
          const error = validateVideo(file);
          if (error) throw new Error(error);
          const url = URL.createObjectURL(file);
          try {
            duration = await new Promise<number>((resolve, reject) => {
              const v = document.createElement("video");
              v.preload = "metadata";
              v.onloadedmetadata = () => resolve(v.duration);
              v.onerror = () => reject(new Error("Não foi possível ler este vídeo."));
              v.src = url;
            });
            if (!Number.isFinite(duration)) throw new Error("Duração inválida.");
          } finally {
            URL.revokeObjectURL(url);
          }
        }
        const extension = frames ? "png" : mediaType === "image" ? "jpg" : file.name.split(".").pop();
        path = `${data.userId}/${kind}/${crypto.randomUUID()}.${extension}`;
        const result = await supabase.storage.from("autodark-media").upload(path, uploadFile);
        if (result.error) throw result.error;
        const resultDb = frames
          ? await supabase
              .from("frames" as any)
              .insert({ user_id: data.userId, name: file.name, path, width, height, channel_id: data.channelId } as any)
          : await supabase
              .from("videos" as any)
              .insert({
                user_id: data.userId,
                name: file.name,
                path,
                duration,
                media_type: mediaType,
                size_bytes: uploadFile.size,
                metadata: mediaType === "image" ? { media_width: width, media_height: height } : {},
                channel_id: data.channelId,
              });
        if (resultDb.error) throw resultDb.error;
        toast.success(`${file.name} importado.`);
      } catch (err) {
        if (path) await supabase.storage.from("autodark-media").remove([path]);
        toast.error(err instanceof Error ? err.message : "Não foi possível importar o arquivo.");
      }
    }
    setBusy(false);
    setProgress("");
    if (input.current) input.current.value = "";
    await router.invalidate();
  }
  async function remove(ids: string[]) {
    if (!window.confirm(`Mover ${ids.length} arquivo(s) para a lixeira?`)) return;
    const result = await supabase.from(kind as any).update({deleted_at:new Date().toISOString()}).in("id",ids).eq("user_id",data.userId);
    if(result.error){toast.error("Não foi possível mover os arquivos para a lixeira.");return;}
    toast.success(ids.length===1?"Arquivo movido para a lixeira.":`${ids.length} arquivos movidos para a lixeira.`);
    setSelected([]);
    await Promise.all([router.invalidate(),loadTrash()]);
  }
  async function restoreItem(id:string){
    const {error}=await supabase.from(kind as any).update({deleted_at:null}).eq("id",id).eq("user_id",data.userId);
    if(error){toast.error("Não foi possível restaurar o arquivo.");return;}
    toast.success("Arquivo restaurado.");
    await Promise.all([router.invalidate(),loadTrash()]);
  }
  const video = data.videos.find((v) => v.id === review);
  return (
    <WorkspaceShell data={data}>
      <div className="page-heading">
        <div>
          <h1>
            {frames ? "Molduras" : "Minha mídia"}
            <span className="text-primary">.</span>
          </h1>
          <p className="subtitle">
            {frames
              ? "Sua identidade visual, em cada publicação."
              : "Seus vídeos e imagens, organizados em um só lugar."}
          </p>
        </div>
        <Button disabled={busy} onClick={() => input.current?.click()}>
          <Upload /> {frames ? "Importar moldura" : "Importar mídia"}
        </Button>
      </div>
      <input
        ref={input}
        type="file"
        hidden
        multiple
        accept={frames ? "image/png" : "video/mp4,video/webm,video/quicktime,image/jpeg,image/png"}
        onChange={(e: ChangeEvent<HTMLInputElement>) => upload(e.target.files)}
      />
      <div
        className={`upload-zone upload-zone--compact ${drag ? "dragging" : ""}`}
        role="button"
        tabIndex={0}
        aria-label="Selecionar arquivos"
        onClick={() => input.current?.click()}
        onKeyDown={(e) => {
          if (e.key === "Enter") input.current?.click();
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          upload(e.dataTransfer.files);
        }}
      >
        <div className="icon-tile green">
          <Upload size={20} />
        </div>
        <strong className="text-sm">{progress || "Arraste seus arquivos ou selecione no computador"}</strong>
        <span className="text-xs text-muted-foreground">
          {frames
            ? "PNG com transparência · 1080 × 1920 pixels"
            : "Vídeos MP4, MOV ou WebM até 250 MB · fotos JPG ou PNG até 8 MB"}
        </span>
        {progress && <progress className="w-48" />}
      </div>
      <div className="library-toolbar flex flex-wrap gap-3 mb-6 items-center">
        <Search size={16} className="text-muted-foreground" />
        <input
          className="bg-transparent text-xs outline-none flex-1"
          placeholder="Buscar pelo nome do arquivo"
          aria-label="Buscar arquivos"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        {!frames && <select aria-label="Filtrar por status" value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} className="library-filter"><option value="all">Todos os status</option><option value="queued">Na fila / preparação</option><option value="published">Publicados</option><option value="failed">Com falha</option><option value="other">Outros</option></select>}
        <select aria-label="Ordenar arquivos" value={sortBy} onChange={(e) => setSortBy(e.target.value)} className="library-filter"><option value="newest">Mais recentes</option><option value="oldest">Mais antigos</option><option value="name">Nome (A–Z)</option></select>
        <span className="eyebrow">{items.length} de {allItems.length} arquivos</span>
        {items.length > 0 && <Button variant="ghost" size="sm" onClick={() => setSelected(selected.length === items.length ? [] : items.map((v) => v.id))}>{selected.length === items.length ? "Limpar seleção" : "Selecionar todos"}</Button>}
        {selected.length > 0 && !frames && (hasCompletePlan ? (
          <Button variant="outline" size="sm" onClick={() => setBulkEditor(true)}>
            <Check /> Preparar publicações ({selected.length})
          </Button>
        ) : (
          <Button variant="outline" size="sm" onClick={() => window.location.assign("/settings")}>
            <Sparkles /> Desbloquear edição em lote
          </Button>
        ))}
        {selected.length > 0 && (
          <Button variant="destructive" size="sm" onClick={() => remove(selected)}>
            <Trash2 /> Excluir ({selected.length})
          </Button>
        )}
      </div>
      {items.length ? (
        <div className="library">
          {items.map((item) => (
            <article className="media-card" key={item.id}>
              {frames ? (
                <img src={item.url} alt={item.name} loading="lazy" decoding="async" />
              ) : item.media_type === "image" ? (
                <img src={item.url} alt={item.name} loading="lazy" decoding="async" />
              ) : (
                <video src={item.url} controls preload="none" />
              )}
              <div className="media-info">
                <div className="flex items-start gap-2">
                  <input
                    type="checkbox"
                    aria-label={`Selecionar ${item.name}`}
                    checked={selected.includes(item.id)}
                    onChange={(e) =>
                      setSelected(
                        e.target.checked
                          ? [...selected, item.id]
                          : selected.filter((id) => id !== item.id),
                      )
                    }
                  />
                  <strong className="flex-1">{item.name}</strong>
                  <Button
                    variant="ghost"
                    size="icon"
                    title="Excluir arquivo"
                    onClick={() => remove([item.id])}
                  >
                    <Trash2 />
                  </Button>
                </div>
                <p className="subtitle">
                  {new Date(item.created_at).toLocaleDateString("pt-BR")}
                  {"duration" in item ? `${item.media_type === "image" ? "" : ` · ${Math.round(item.duration)}s`} · ${videoStatus[item.status] ?? item.status}` : ""}
                </p>
                {!frames && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="mt-3 w-full"
                    onClick={() => setReview(item.id)}
                  >
                    <Scan /> Personalizar e revisar
                  </Button>
                )}
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="panel">
          <Empty
            icon={frames ? Scan : Clapperboard}
            title={frames ? "Sua primeira moldura" : "Sua biblioteca está vazia"}
            description={
              frames
                ? "Adicione uma moldura transparente para manter sua identidade visual."
                : "Importe vídeos ou fotos JPG/PNG para preparar publicações no Instagram."
            }
          />
        </div>
      )}
      <section className="mt-8 rounded-xl border border-border p-4">
        <div className="flex items-center justify-between gap-3">
          <div><h2 className="font-semibold">Lixeira</h2><p className="text-xs text-muted-foreground">{trashItems.length} arquivo(s) excluído(s). Você pode restaurá-los quando quiser.</p></div>
          <Button variant="outline" size="sm" onClick={()=>setTrashOpen(v=>!v)}>{trashOpen?"Ocultar":"Abrir lixeira"}</Button>
        </div>
        {trashOpen&&<div className="mt-3 divide-y divide-border">{trashItems.length===0?<p className="py-4 text-sm text-muted-foreground">A lixeira está vazia.</p>:trashItems.map(item=><div key={item.id} className="flex items-center justify-between gap-3 py-3"><div className="min-w-0"><strong className="block truncate text-sm">{item.name}</strong><span className="text-xs text-muted-foreground">Excluído em {new Date(item.deleted_at).toLocaleString("pt-BR")}</span></div><Button size="sm" variant="outline" onClick={()=>void restoreItem(item.id)}>Restaurar</Button></div>)}</div>}
      </section>
      {video && <Review data={data} video={video} close={() => setReview(null)} />}
      {bulkEditor && <BulkPublicationEditor videos={data.videos.filter((v) => selected.includes(v.id))} close={() => setBulkEditor(false)} />}
    </WorkspaceShell>
  );
}

const captionPlatforms = ["instagram", "tiktok", "youtube"] as const;
type BatchMode = "shared" | "individual";
type BatchDraft = { caption: string; hashtags: string };

function cleanHashtags(value: string) {
  const tags = value.split(/[\s,]+/).map((tag) => tag.trim()).filter(Boolean);
  return [...new Set(tags.map((tag) => tag.startsWith("#") ? tag : "#" + tag.replace(/^#+/, "")).filter((tag) => tag.length > 1))].join(" ");
}

function BulkPublicationEditor({
  videos,
  close,
}: {
  videos: WorkspaceData["videos"];
  close: () => void;
}) {
  const router = useRouter();
  const [captionMode, setCaptionMode] = useState<BatchMode>("individual");
  const [hashtagMode, setHashtagMode] = useState<BatchMode>("individual");
  const [sharedCaption, setSharedCaption] = useState("");
  const [sharedHashtags, setSharedHashtags] = useState("");
  const [drafts, setDrafts] = useState<Record<string, BatchDraft>>(() =>
    Object.fromEntries(videos.map((video) => {
      const draft = readCaption(video.metadata, "instagram");
      return [video.id, { caption: draft.caption, hashtags: draft.hashtags }];
    })),
  );
  const [formats, setFormats] = useState<Record<string, "REELS" | "FEED" | "STORIES">>(() =>
    Object.fromEntries(videos.map((video) => {
      const metadata = video.metadata as Record<string, unknown>;
      const saved = metadata.instagram_format;
      const fallback = video.media_type === "image" ? "FEED" : "REELS";
      return [video.id, saved === "FEED" || saved === "STORIES" || saved === "REELS" ? saved : fallback];
    })) as Record<string, "REELS" | "FEED" | "STORIES">,
  );
  const [saving, setSaving] = useState(false);
  const [generating, setGenerating] = useState(false);

  async function generateVariations() {
    if (!sharedCaption.trim() || generating) return;
    setGenerating(true);
    try {
      const result = await generateCaptionVariations({
        data: {
          caption: sharedCaption,
          count: videos.length,
          videoNames: videos.map((video) => video.name),
        },
      });
      if (result.error || !result.variations) {
        toast.error(result.error ?? "Não foi possível gerar as variações.");
        return;
      }
      setDrafts((current) => Object.fromEntries(videos.map((video, index) => [
        video.id,
        {
          caption: result.variations?.[index] ?? current[video.id]?.caption ?? "",
          hashtags: current[video.id]?.hashtags ?? "",
        },
      ])));
      setCaptionMode("individual");
      toast.success(`Foram geradas ${result.variations.length} variações. Revise antes de salvar.`);
    } catch {
      toast.error("Falha ao conectar com a IA. Tente novamente.");
    } finally {
      setGenerating(false);
    }
  }

  function updateDraft(id: string, field: keyof BatchDraft, value: string) {
    setDrafts((current) => ({
      ...current,
      [id]: { ...(current[id] ?? { caption: "", hashtags: "" }), [field]: value },
    }));
  }

  async function saveBatch() {
    if (!videos.length || saving) return;
    setSaving(true);
    let saved = 0;
    let failed = 0;
    for (const video of videos) {
      const draft = drafts[video.id] ?? { caption: "", hashtags: "" };
      const caption = captionMode === "shared" ? sharedCaption : draft.caption;
      const hashtags = cleanHashtags(hashtagMode === "shared" ? sharedHashtags : draft.hashtags);
      let metadata = video.metadata;
      for (const platform of captionPlatforms) {
        const previous = readCaption(metadata, platform);
        metadata = saveCaption(metadata, platform, { ...previous, caption, hashtags }) as typeof metadata;
      }
      metadata = { ...(metadata as Record<string, unknown>), instagram_format: formats[video.id] ?? (video.media_type === "image" ? "FEED" : "REELS") } as typeof metadata;
      const result = await supabase.from("videos").update({ metadata }).eq("id", video.id);
      if (result.error) failed += 1;
      else saved += 1;
    }
    if (failed) toast.error(`${saved} arquivo(s) salvo(s); ${failed} não puderam ser atualizados.`);
    else toast.success("Publicações preparadas para " + saved + " vídeo(s).");
    setSaving(false);
    if (!failed) close();
    await router.invalidate();
  }

  return (
    <div className="fixed inset-0 z-[60] bg-foreground/50 flex items-center justify-center p-3 sm:p-5" role="dialog" aria-modal="true" aria-label="Preparar publicações em lote">
      <div className="form-dialog batch-editor bg-card border border-border rounded-lg w-full max-w-4xl max-h-[92vh] overflow-auto">
        <div className="section-title">
          <div>
            <span className="eyebrow">PUBLICAÇÃO EM LOTE</span>
            <h2 className="text-lg font-bold mt-1">Preparar {videos.length} publicações</h2>
            <p className="subtitle">Escolha o formato de cada arquivo e distribua legendas e hashtags pelo lote.</p>
          </div>
          <Button variant="ghost" onClick={close}>Fechar</Button>
        </div>
        <section className="batch-editor-section">
          <div className="batch-editor-heading">
            <div><strong>Formato de publicação</strong><p>Defina o destino de cada arquivo. Imagens não podem ser Reels.</p></div>
          </div>
          <div className="batch-video-list">
            {videos.map((video, index) => (
              <article className="batch-video-item" key={video.id}>
                <div className="batch-video-title"><span>{String(index + 1).padStart(2, "0")}</span><strong title={video.name}>{video.name}</strong></div>
                <label className="field">Publicar como
                  <select
                    value={formats[video.id] ?? (video.media_type === "image" ? "FEED" : "REELS")}
                    onChange={(e) => {
                      const next = e.target.value as "REELS" | "FEED" | "STORIES";
                      if (next === "STORIES" && video.media_type !== "image" &&
                        (Number(video.duration) < 3 || Number(video.duration) > 60 || Number(video.size_bytes) > 100 * 1024 * 1024)) {
                        toast.error("Para Stories, o vídeo precisa ter entre 3 e 60 segundos e até 100 MB.");
                        return;
                      }
                      if (next === "FEED" && video.media_type === "image") {
                        const media = video.metadata as Record<string, unknown>;
                        const width = Number(media.media_width ?? 0);
                        const height = Number(media.media_height ?? 0);
                        const ratio = width && height ? width / height : 1;
                        if (ratio < 0.8 || ratio > 1.91) {
                          toast.error("Para o Feed, a imagem precisa ter proporção entre 4:5 e 1,91:1. Use Stories para este formato.");
                          return;
                        }
                      }
                      setFormats((current) => ({ ...current, [video.id]: next }));
                    }}
                  >
                    {video.media_type !== "image" && <option value="REELS">Reels</option>}
                    <option value="FEED">Feed</option>
                    <option value="STORIES">Stories</option>
                  </select>
                </label>
              </article>
            ))}
          </div>
        </section>
        <section className="batch-editor-section">
          <div className="batch-editor-heading">
            <div><strong>Legendas</strong><p>Escolha como a legenda será aplicada aos vídeos.</p></div>
            <div className="batch-mode-switch">
              <button type="button" className={captionMode === "shared" ? "active" : ""} onClick={() => setCaptionMode("shared")}>Uma para todos</button>
              <button type="button" className={captionMode === "individual" ? "active" : ""} onClick={() => setCaptionMode("individual")}>Individual</button>
            </div>
          </div>
          {captionMode === "shared" ? (
            <label className="field">Legenda-base do lote<textarea rows={4} value={sharedCaption} onChange={(e) => setSharedCaption(e.target.value)} placeholder="Escreva a legenda que será aplicada a todos os vídeos..." /></label>
          ) : (
            <div className="batch-video-list">
              {videos.map((video, index) => (
                <article className="batch-video-item" key={video.id}>
                  <div className="batch-video-title"><span>{String(index + 1).padStart(2, "0")}</span><strong title={video.name}>{video.name}</strong></div>
                  <label className="field">Legenda deste vídeo<textarea rows={3} value={drafts[video.id]?.caption ?? ""} onChange={(e) => updateDraft(video.id, "caption", e.target.value)} placeholder="Escreva uma legenda individual..." /></label>
                </article>
              ))}
            </div>
          )}
          <div className="batch-variation">
            <div className="batch-variation-copy"><Sparkles size={17} /><span><strong>Variar a legenda para cada vídeo</strong><small>Gera versões diferentes mantendo o contexto e a mensagem da legenda-base.</small></span></div>
            <Button type="button" size="sm" variant="outline" disabled={generating || !sharedCaption.trim()} onClick={generateVariations}><Sparkles size={15} /> {generating ? "Gerando..." : "Variar com IA"}</Button>
          </div>
          <p className="batch-editor-note">Escreva a legenda-base no modo “Uma para todos” e gere uma versão contextual para cada vídeo. As variações abrem no modo individual para revisão antes de salvar.</p>
        </section>
        <section className="batch-editor-section">
          <div className="batch-editor-heading">
            <div><strong>Hashtags</strong><p>Digite uma vez para todo o lote ou escolha hashtags por vídeo.</p></div>
            <div className="batch-mode-switch">
              <button type="button" className={hashtagMode === "shared" ? "active" : ""} onClick={() => setHashtagMode("shared")}>Um conjunto para todos</button>
              <button type="button" className={hashtagMode === "individual" ? "active" : ""} onClick={() => setHashtagMode("individual")}>Individual</button>
            </div>
          </div>
          {hashtagMode === "shared" ? (
            <label className="field">Hashtags do lote<input value={sharedHashtags} onChange={(e) => setSharedHashtags(e.target.value)} placeholder="#motivacao #curiosidades #historias" /></label>
          ) : (
            <div className="batch-video-list">
              {videos.map((video, index) => (
                <article className="batch-video-item" key={video.id}>
                  <div className="batch-video-title"><span>{String(index + 1).padStart(2, "0")}</span><strong title={video.name}>{video.name}</strong></div>
                  <label className="field">Hashtags deste vídeo<input value={drafts[video.id]?.hashtags ?? ""} onChange={(e) => updateDraft(video.id, "hashtags", e.target.value)} placeholder="#tema #assunto #canal" /></label>
                </article>
              ))}
            </div>
          )}
          <div className="batch-hashtag-note"><strong>Um campo, vários destinos</strong><span>As hashtags serão organizadas e salvas nos rascunhos de Instagram Reels, TikTok e YouTube Shorts para cada vídeo. Você poderá revisar o conteúdo por plataforma antes da publicação.</span></div>
        </section>
        <div className="batch-editor-footer">
          <span>{videos.length} vídeos selecionados · alterações salvas como rascunho</span>
          <div><Button variant="ghost" onClick={close} disabled={saving}>Cancelar</Button><Button onClick={saveBatch} disabled={saving || !videos.length}><Check /> {saving ? "Salvando..." : "Salvar lote"}</Button></div>
        </div>
      </div>
    </div>
  );
}

function Review({
  data,
  video,
  close,
}: {
  data: WorkspaceData;
  video: WorkspaceData["videos"][number];
  close: () => void;
}) {
  const router = useRouter();
  const [frame, setFrame] = useState(video.frame_id ?? "");
  const [platform, setPlatform] = useState("instagram");
  const [caption, setCaption] = useState(() => readCaption(video.metadata, "instagram").caption);
  const [title, setTitle] = useState(() => readCaption(video.metadata, "instagram").title);
  const [hashtags, setHashtags] = useState(() => readCaption(video.metadata, "instagram").hashtags);
  const [saving, setSaving] = useState(false);
  const [studioOpen, setStudioOpen] = useState(false);
  const [savedMetadata, setSavedMetadata] = useState<Record<string, unknown>>((video.metadata ?? {}) as Record<string, unknown>);
  const [renderJobId, setRenderJobId] = useState<string | null>(null);
  const [renderStatus, setRenderStatus] = useState<string | null>(null);
  const [renderedUrl, setRenderedUrl] = useState<string | null>(null);
  const [renderError, setRenderError] = useState<string | null>(null);
  const metadata = savedMetadata;
  const designs = (metadata.publication_designs ?? {}) as Record<string, PublicationDesign>;
  const platformDesigns = Object.entries(designs).filter(([key]) => key.startsWith(`${platform}:`));
  const initialDesign = designs[`${platform}:${video.media_type === "image" ? "FEED" : "REELS"}`] ?? platformDesigns[platformDesigns.length - 1]?.[1] ?? null;
  const selected = data.frames.find((f) => f.id === frame);
  async function saveDesign(design: PublicationDesign) {
    const nextMetadata = { ...metadata, publication_designs: { ...designs, [`${design.platform}:${design.format}`]: design } };
    const { error } = await supabase.from("videos").update({ metadata: nextMetadata, status: "customizing" }).eq("id", video.id);
    if (error) throw error;
    setSavedMetadata(nextMetadata);
    await router.invalidate();
    setStudioOpen(false);
  }
  async function queueImageRender() {
    if (video.media_type !== "image") {
      toast.error("A renderização de vídeo será ativada na próxima etapa.");
      return;
    }
    const design = initialDesign;
    if (!design) {
      toast.error("Abra o Estúdio, salve um projeto visual e tente novamente.");
      return;
    }
    setRenderStatus("queued");
    setRenderError(null);
    setRenderedUrl(null);
    const { data: job, error } = await supabase.from("render_jobs" as any).insert({
      user_id: data.userId,
      video_id: video.id,
      source_bucket: "autodark-media",
      source_path: video.path,
      output_bucket: "autodark-media",
      media_kind: "image",
      platform: design.platform,
      format: design.format,
      design,
      status: "queued",
    }).select("id").single();
    if (error || !job?.id) {
      setRenderStatus(null);
      toast.error("Não foi possível colocar a imagem na fila. Confirme se a migration 0009 foi aplicada.");
      return;
    }
    setRenderJobId(job.id);
    toast.success("Imagem enviada para a fila de renderização.");
  }

  useEffect(() => {
    if (!renderJobId) return;
    let active = true;
    let timer: ReturnType<typeof window.setInterval> | undefined;
    const check = async () => {
      const { data: job } = await supabase.from("render_jobs" as any)
        .select("status, output_path, error").eq("id", renderJobId).maybeSingle();
      if (!active || !job) return;
      setRenderStatus(job.status);
      if (job.status === "completed") {
        if (job.output_path) {
          const { data: signed } = await supabase.storage.from("autodark-media").createSignedUrl(job.output_path, 3600);
          if (active && signed?.signedUrl) setRenderedUrl(signed.signedUrl);
        }
        if (timer) window.clearInterval(timer);
      } else if (job.status === "failed") {
        setRenderError(job.error || "Falha ao renderizar a imagem.");
        if (timer) window.clearInterval(timer);
      }
    };
    timer = window.setInterval(() => void check(), 2500);
    void check();
    return () => { active = false; if (timer) window.clearInterval(timer); };
  }, [renderJobId]);

  async function save() {
    setSaving(true);
    const { error } = await supabase
      .from("videos")
      .update({
        frame_id: frame || null,
        status: "customizing",
        metadata: saveCaption(savedMetadata, platform, { caption, title, hashtags }),
      })
      .eq("id", video.id);
    if (error) toast.error("Não foi possível salvar.");
    else {
      setSavedMetadata(saveCaption(savedMetadata, platform, { caption, title, hashtags }) as Record<string, unknown>);
      toast.success("Rascunho salvo.");
      await router.invalidate();
    }
    setSaving(false);
  }
  return (
    <div
      className="fixed inset-0 z-50 bg-foreground/40 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Revisar vídeo"
    >
      <div className="form-dialog bg-card border border-border rounded-lg w-full max-w-3xl max-h-[90vh] overflow-auto p-6">
        <div className="section-title">
          <h2>Personalizar e revisar</h2>
          <Button variant="ghost" onClick={close}>
            Fechar
          </Button>
        </div>
        <div className="settings-grid">
          <div>
            <div className="relative bg-muted aspect-[9/16] max-h-[440px] mx-auto">
              {video.media_type === "image" ? <img src={video.url} alt={video.name} className="w-full h-full object-contain" /> : <video src={video.url} controls className="w-full h-full object-contain" />}
              {selected && (
                <img
                  src={selected.url}
                  alt="Moldura selecionada"
                  className="absolute inset-0 w-full h-full object-contain pointer-events-none"
                />
              )}
            </div>
            <p className="subtitle">Prévia visual — arquivo final ainda não processado.</p>
          </div>
          <div>
            <label className="field">
              Moldura
              <select aria-label="Moldura" value={frame} onChange={(e) => setFrame(e.target.value)}>
                <option value="">Sem moldura</option>
                {data.frames.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Plataforma
              <select
                aria-label="Plataforma"
                value={platform}
                onChange={(e) => {
                  const draft = readCaption(video.metadata, e.target.value);
                  setPlatform(e.target.value);
                  setCaption(draft.caption);
                  setTitle(draft.title);
                  setHashtags(draft.hashtags);
                }}
              >
                <option value="instagram">Instagram Reels</option>
                <option value="tiktok">TikTok</option>
                <option value="youtube">YouTube Shorts</option>
              </select>
            </label>
            {platform === "youtube" && (
              <label className="field">
                Título
                <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={100} />
              </label>
            )}
            <label className="field">
              {platform === "instagram" ? "Legenda" : "Descrição"}
              <textarea
                aria-label={platform === "instagram" ? "Legenda" : "Descrição"}
                rows={3}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
              />
            </label>
            <label className="field">
              Hashtags
              <input value={hashtags} onChange={(e) => setHashtags(e.target.value)} />
            </label>
            <Button type="button" variant="outline" onClick={() => setStudioOpen(true)} className="w-full mb-2">
              <Scan /> Abrir estúdio de criação
            </Button>
            {video.media_type === "image" ? (
              <Button type="button" variant="outline" onClick={() => void queueImageRender()} disabled={renderStatus === "queued" || renderStatus === "processing"} className="w-full mb-2">
                <Sparkles /> {renderStatus === "queued" || renderStatus === "processing" ? "Renderizando imagem..." : "Renderizar imagem final"}
              </Button>
            ) : (
              <p className="text-xs text-muted-foreground mb-2">Renderização de vídeo com FFmpeg será conectada na próxima etapa.</p>
            )}
            {renderStatus && <p className="text-xs text-muted-foreground mb-2">Status da renderização: {renderStatus === "queued" ? "Na fila" : renderStatus === "processing" ? "Processando" : renderStatus === "completed" ? "Concluída" : renderStatus === "failed" ? "Falhou" : renderStatus}</p>}
            {renderError && <p className="text-xs text-destructive mb-2">{renderError}</p>}
            {renderedUrl && <div className="rounded-md border border-border p-2 mb-2"><img src={renderedUrl} alt="Imagem final renderizada" className="w-full rounded"/><a href={renderedUrl} target="_blank" rel="noreferrer" className="text-sm text-primary underline mt-2 inline-block">Abrir imagem final</a></div>}
            <Button disabled={saving} onClick={save} className="w-full">
              <Check /> Salvar rascunho
            </Button>
            <p className="subtitle">
              O projeto visual fica salvo no rascunho. A composição no arquivo final será aplicada
              pela etapa de renderização antes da publicação.
            </p>
          </div>
        </div>
      </div>
      {studioOpen && <PublicationStudio mediaUrl={video.url} mediaType={video.media_type === "image" ? "image" : "video"} initialDesign={initialDesign} onSave={saveDesign} onClose={() => setStudioOpen(false)} />}
    </div>
  );
}
