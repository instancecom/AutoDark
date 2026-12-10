import { useEffect, useMemo, useRef, useState } from "react";
import { Image as KonvaImage, Layer, Rect, Stage, Text, Transformer } from "react-konva";
import type Konva from "konva";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ImagePlus, Type, Square, Trash2, X, Save, Upload, Layers3 } from "lucide-react";

type StudioElement =
  | { id: string; type: "text"; text: string; x: number; y: number; width: number; fontSize: number; fill: string; fontFamily: string; rotation: number }
  | { id: string; type: "image"; role: "frame" | "logo"; src: string; x: number; y: number; width: number; height: number; rotation: number }
  | { id: string; type: "shape"; x: number; y: number; width: number; height: number; fill: string; opacity: number; rotation: number };

export type PublicationDesign = {
  version: 1;
  platform: string;
  format: string;
  width: number;
  height: number;
  background: string;
  elements: StudioElement[];
  mediaCrop?: { zoom: number; x: number; y: number };
};

type Props = {
  mediaUrl: string;
  mediaType: "video" | "image";
  initialDesign?: PublicationDesign | null;
  onSave: (design: PublicationDesign) => Promise<void>;
  onClose: () => void;
};

function useImage(src: string) {
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  useEffect(() => {
    if (!src) { setImage(null); return; }
    const img = new window.Image();
    img.onload = () => setImage(img);
    img.onerror = () => toast.error("Não foi possível carregar uma imagem do projeto.");
    img.src = src;
    return () => { img.onload = null; img.onerror = null; };
  }, [src]);
  return image;
}

function AssetNode({ item, selected, onSelect, onChange }: {
  item: Extract<StudioElement, { type: "image" }>;
  selected: boolean;
  onSelect: () => void;
  onChange: (patch: Partial<StudioElement>) => void;
}) {
  const image = useImage(item.src);
  return (
    <KonvaImage
      image={image ?? undefined}
      x={item.x} y={item.y} width={item.width} height={item.height}
      rotation={item.rotation} draggable
      onClick={onSelect} onTap={onSelect}
      onDragEnd={(e) => onChange({ x: e.target.x(), y: e.target.y() })}
      onTransformEnd={(e) => {
        const node = e.target;
        onChange({ x: node.x(), y: node.y(), width: Math.max(24, node.width() * node.scaleX()), height: Math.max(24, node.height() * node.scaleY()), rotation: node.rotation() });
        node.scaleX(1); node.scaleY(1);
      }}
      name={selected ? "selected-node" : ""}
    />
  );
}

export function PublicationStudio({ mediaUrl, mediaType, initialDesign, onSave, onClose }: Props) {
  const [platform, setPlatform] = useState(initialDesign?.platform ?? "instagram");
  const [format, setFormat] = useState(initialDesign?.format ?? (mediaType === "video" ? "REELS" : "FEED"));
  const [background, setBackground] = useState(initialDesign?.background ?? "#111827");
  const [mediaCrop, setMediaCrop] = useState(initialDesign?.mediaCrop ?? { zoom: 1, x: 50, y: 50 });
  const [elements, setElements] = useState<StudioElement[]>(initialDesign?.elements ?? []);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [videoTick, setVideoTick] = useState(0);
  const stageRef = useRef<Konva.Stage>(null);
  const transformerRef = useRef<Konva.Transformer>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const selected = elements.find((item) => item.id === selectedId);
  const dimensions = useMemo(() => {
    if (format === "STORIES" || format === "REELS" || format === "SHORTS" || format === "TIKTOK") return { width: 1080, height: 1920 };
    if (format === "FEED_SQUARE") return { width: 1080, height: 1080 };
    if (format === "FEED_LANDSCAPE") return { width: 1080, height: 566 };
    return { width: 1080, height: 1350 };
  }, [format]);
  const scale = Math.min(420 / dimensions.width, 680 / dimensions.height);
  const stageWidth = dimensions.width * scale;
  const stageHeight = dimensions.height * scale;


  useEffect(() => {
    if (!selectedId || !stageRef.current || !transformerRef.current) return;
    const node = stageRef.current.findOne(".selected-node");
    transformerRef.current.nodes(node ? [node] : []);
    transformerRef.current.getLayer()?.batchDraw();
  }, [selectedId, elements]);

  useEffect(() => {
    if (mediaType !== "video" || !videoRef.current) return;
    let frame = 0;
    let active = true;
    const tick = () => {
      if (!active) return;
      setVideoTick((value) => value + 1);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => { active = false; cancelAnimationFrame(frame); };
  }, [mediaType]);

  function update(id: string, patch: Partial<StudioElement>) {
    setElements((current) => current.map((item) => item.id === id ? { ...item, ...patch } as StudioElement : item));
  }
  function addText() {
    const id = crypto.randomUUID();
    setElements((current) => [...current, { id, type: "text", text: "Seu texto aqui", x: 100, y: 220, width: 880, fontSize: 64, fill: "#ffffff", fontFamily: "Arial", rotation: 0 }]);
    setSelectedId(id);
  }
  function addShape() {
    const id = crypto.randomUUID();
    setElements((current) => [...current, { id, type: "shape", x: 80, y: 160, width: 920, height: 220, fill: "#000000", opacity: 0.55, rotation: 0 }]);
    setSelectedId(id);
  }
  async function importAsset(file: File, role: "frame" | "logo") {
    if (!file.type.startsWith("image/")) { toast.error("Escolha um arquivo de imagem."); return; }
    if (file.size > 3 * 1024 * 1024) { toast.error("A imagem deve ter até 3 MB."); return; }
    const src = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error("Não foi possível ler a imagem."));
      reader.readAsDataURL(file);
    });
    const img = new window.Image();
    img.onload = () => {
      const max = role === "logo" ? 300 : 1920;
      const ratio = Math.min(1, max / Math.max(img.width, img.height));
      const width = Math.max(1, Math.round(img.width * ratio));
      const height = Math.max(1, Math.round(img.height * ratio));
      const canvas = document.createElement("canvas");
      canvas.width = width; canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) { toast.error("Não foi possível preparar a imagem."); return; }
      ctx.drawImage(img, 0, 0, width, height);
      const optimized = canvas.toDataURL("image/png");
      const id = crypto.randomUUID();
      const item: StudioElement = { id, type: "image", role, src: optimized, x: role === "logo" ? 70 : 0, y: role === "logo" ? 70 : 0, width: role === "logo" ? Math.min(180, width) : dimensions.width, height: role === "logo" ? Math.min(180, height) : dimensions.height, rotation: 0 };
      setElements((current) => [...current, item]);
      setSelectedId(id);
    };
    img.onerror = () => toast.error("Arquivo de imagem inválido.");
    img.src = src;
  }
  async function save() {
    setSaving(true);
    try {
      await onSave({ version: 1, platform, format, ...dimensions, background, elements, mediaCrop });
      toast.success("Projeto visual salvo.");
    } catch {
      toast.error("Não foi possível salvar o projeto visual.");
    } finally { setSaving(false); }
  }

  const video = videoRef.current;
  void videoTick;
  return (
    <div className="fixed inset-0 z-[90] bg-background flex flex-col overflow-hidden" role="dialog" aria-modal="true" aria-label="Estúdio de criação">
      <header className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
        <div className="min-w-0"><span className="eyebrow">AUTODARK STUDIO</span><h2 className="font-bold">Editor de publicações</h2></div>
        <div className="flex gap-2"><Button variant="outline" onClick={onClose}><X size={16}/> Fechar</Button><Button onClick={save} disabled={saving}><Save size={16}/>{saving ? "Salvando..." : "Salvar projeto"}</Button></div>
      </header>
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)_280px]">
        <aside className="border-b lg:border-b-0 lg:border-r border-border p-4 space-y-4 overflow-y-auto">
          <div><label className="field">Plataforma<select value={platform} onChange={(e) => setPlatform(e.target.value)}><option value="instagram">Instagram</option><option value="tiktok">TikTok</option><option value="youtube">YouTube</option><option value="telegram">Telegram</option></select></label>
          <label className="field">Formato<select value={format} onChange={(e) => setFormat(e.target.value)}><option value="REELS" disabled={mediaType === "image"}>Reels / vídeo vertical</option><option value="FEED">Feed · Retrato 4:5</option><option value="FEED_SQUARE">Feed · Quadrado</option><option value="FEED_LANDSCAPE">Feed · Paisagem</option><option value="STORIES">Stories · 9:16</option><option value="SHORTS">Shorts</option><option value="TIKTOK">TikTok</option></select></label></div>
          <div className="space-y-2"><p className="eyebrow">ADICIONAR ELEMENTOS</p>
            <Button variant="outline" className="w-full justify-start" onClick={addText}><Type size={16}/> Adicionar texto</Button>
            <Button variant="outline" className="w-full justify-start" onClick={addShape}><Square size={16}/> Adicionar faixa / forma</Button>
            <Button variant="outline" className="w-full justify-start" onClick={() => fileInputRef.current?.click()}><ImagePlus size={16}/> Importar moldura</Button>
            <Button variant="outline" className="w-full justify-start" onClick={() => logoInputRef.current?.click()}><Upload size={16}/> Ícone / logo do canal</Button>
            <input ref={fileInputRef} hidden type="file" accept="image/*" onChange={(e) => { const file = e.target.files?.[0]; if (file) void importAsset(file, "frame"); e.currentTarget.value = ""; }}/>
            <input ref={logoInputRef} hidden type="file" accept="image/*" onChange={(e) => { const file = e.target.files?.[0]; if (file) void importAsset(file, "logo"); e.currentTarget.value = ""; }}/>
          </div>
          <div className="space-y-2"><p className="eyebrow">CAMADAS</p>
            {elements.length === 0 && <p className="text-xs text-muted-foreground">Adicione textos, molduras e elementos para começar.</p>}
            {elements.map((item, index) => <button key={item.id} type="button" onClick={() => setSelectedId(item.id)} className={`w-full text-left rounded-md border px-3 py-2 text-sm flex items-center gap-2 ${selectedId === item.id ? "border-primary bg-primary/5" : "border-border"}`}><Layers3 size={14}/><span className="truncate flex-1">{item.type === "text" ? item.text : item.type === "shape" ? "Faixa / forma" : item.role === "frame" ? "Moldura importada" : "Logo do canal"}</span><span className="text-muted-foreground text-xs">{index + 1}</span></button>)}
          </div>
        </aside>
        <main className="min-h-0 flex items-center justify-center overflow-auto bg-muted/40 p-3 sm:p-6">
          <div className="relative shadow-2xl" style={{ width: stageWidth, height: stageHeight, maxWidth: "100%" }}>
            <div className="absolute inset-0" style={{ backgroundColor: background }} />
            {mediaType === "video" ? <video ref={videoRef} src={mediaUrl} muted autoPlay loop playsInline className="absolute inset-0 w-full h-full object-cover" style={{ objectPosition: `${mediaCrop.x}% ${mediaCrop.y}%`, transform: `scale(${mediaCrop.zoom})` }} /> : <img src={mediaUrl} alt="Mídia principal" className="absolute inset-0 w-full h-full object-cover" style={{ objectPosition: `${mediaCrop.x}% ${mediaCrop.y}%`, transform: `scale(${mediaCrop.zoom})` }} /> }
            <Stage ref={stageRef} width={stageWidth} height={stageHeight} scaleX={scale} scaleY={scale} onMouseDown={(e) => { if (e.target === e.target.getStage()) setSelectedId(null); }} onTouchStart={(e) => { if (e.target === e.target.getStage()) setSelectedId(null); }}>
              <Layer>
                <Rect x={0} y={0} width={dimensions.width} height={dimensions.height} fill="rgba(0,0,0,0)" listening={false}/>
                {elements.filter((item) => item.type === "shape").map((item) => item.type === "shape" && <Rect key={item.id} x={item.x} y={item.y} width={item.width} height={item.height} fill={item.fill} opacity={item.opacity} rotation={item.rotation} draggable onClick={() => setSelectedId(item.id)} onTap={() => setSelectedId(item.id)} onDragEnd={(e) => update(item.id, { x: e.target.x(), y: e.target.y() })} onTransformEnd={(e) => { const node = e.target; update(item.id, { x: node.x(), y: node.y(), width: Math.max(24, node.width() * node.scaleX()), height: Math.max(24, node.height() * node.scaleY()), rotation: node.rotation() }); node.scaleX(1); node.scaleY(1); }} name={selectedId === item.id ? "selected-node" : ""}/>)}
                {elements.filter((item) => item.type === "image").map((item) => item.type === "image" && <AssetNode key={item.id} item={item} selected={selectedId === item.id} onSelect={() => setSelectedId(item.id)} onChange={(patch) => update(item.id, patch)}/>)}
                {elements.filter((item) => item.type === "text").map((item) => item.type === "text" && <Text key={item.id} text={item.text} x={item.x} y={item.y} width={item.width} fontSize={item.fontSize} fill={item.fill} fontFamily={item.fontFamily} rotation={item.rotation} draggable onClick={() => setSelectedId(item.id)} onTap={() => setSelectedId(item.id)} onDragEnd={(e) => update(item.id, { x: e.target.x(), y: e.target.y() })} onTransformEnd={(e) => { const node = e.target; update(item.id, { x: node.x(), y: node.y(), width: Math.max(24, node.width() * node.scaleX()), fontSize: Math.max(12, item.fontSize * node.scaleY()), rotation: node.rotation() }); node.scaleX(1); node.scaleY(1); }} name={selectedId === item.id ? "selected-node" : ""}/>)}
                <Transformer ref={transformerRef} rotateEnabled keepRatio={false} enabledAnchors={["top-left","top-right","bottom-left","bottom-right","middle-left","middle-right","top-center","bottom-center"]}/>
              </Layer>
            </Stage>
            {mediaType === "video" && !video?.paused && <span className="absolute bottom-2 left-2 rounded bg-black/60 px-2 py-1 text-[10px] text-white pointer-events-none">PRÉVIA DO VÍDEO</span>}
          </div>
        </main>
        <aside className="border-t lg:border-t-0 lg:border-l border-border p-4 overflow-y-auto space-y-4">
          <p className="eyebrow">PROPRIEDADES</p>
          {!selected && <p className="text-sm text-muted-foreground">Selecione uma camada no quadro ou na lista para editar suas propriedades.</p>}
          {selected?.type === "text" && <div className="space-y-3"><label className="field">Texto<input value={selected.text} onChange={(e) => update(selected.id, { text: e.target.value })}/></label><label className="field">Tamanho da fonte<input type="number" min="12" max="240" value={selected.fontSize} onChange={(e) => update(selected.id, { fontSize: Number(e.target.value) })}/></label><label className="field">Cor<input type="color" value={selected.fill} onChange={(e) => update(selected.id, { fill: e.target.value })}/></label><label className="field">Fonte<select value={selected.fontFamily} onChange={(e) => update(selected.id, { fontFamily: e.target.value })}><option>Arial</option><option>Georgia</option><option>Impact</option><option>Verdana</option></select></label></div>}
          {selected?.type === "shape" && <div className="space-y-3"><label className="field">Cor<input type="color" value={selected.fill} onChange={(e) => update(selected.id, { fill: e.target.value })}/></label><label className="field">Opacidade<input type="range" min="0" max="1" step="0.05" value={selected.opacity} onChange={(e) => update(selected.id, { opacity: Number(e.target.value) })}/></label></div>}
          {selected?.type === "image" && <div className="space-y-3"><p className="text-sm font-medium">{selected.role === "frame" ? "Moldura" : "Logo do canal"}</p><p className="text-xs text-muted-foreground">Arraste para posicionar. Use os pontos de controle no quadro para redimensionar e girar.</p></div>}
          {selected && <Button variant="destructive" className="w-full" onClick={() => { setElements((current) => current.filter((item) => item.id !== selected.id)); setSelectedId(null); }}><Trash2 size={15}/> Remover camada</Button>}
          <div className="border-t border-border pt-4 space-y-3"><p className="eyebrow">ENQUADRAMENTO DA MÍDIA</p><label className="field">Zoom · {mediaCrop.zoom.toFixed(2)}x<input type="range" min="1" max="3" step="0.05" value={mediaCrop.zoom} onChange={(e) => setMediaCrop((v) => ({ ...v, zoom: Number(e.target.value) }))}/></label><label className="field">Posição horizontal<input type="range" min="0" max="100" value={mediaCrop.x} onChange={(e) => setMediaCrop((v) => ({ ...v, x: Number(e.target.value) }))}/></label><label className="field">Posição vertical<input type="range" min="0" max="100" value={mediaCrop.y} onChange={(e) => setMediaCrop((v) => ({ ...v, y: Number(e.target.value) }))}/></label><Button variant="outline" className="w-full" onClick={() => setMediaCrop({ zoom: 1, x: 50, y: 50 })}>Redefinir enquadramento</Button><label className="field">Cor de fundo<input type="color" value={background} onChange={(e) => setBackground(e.target.value)}/></label><p className="text-xs text-muted-foreground">Área de criação: {dimensions.width} × {dimensions.height}px. O projeto é salvo separadamente do arquivo original.</p></div>
        </aside>
      </div>
    </div>
  );
}
