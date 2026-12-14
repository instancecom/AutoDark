import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Download, QrCode, Copy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";

type LinkRow = { id:string; code:string; title:string };
type BioRow = { id:string; slug:string; name:string };

export function QrCodesPanel(){
  const [links,setLinks]=useState<LinkRow[]>([]);
  const [pages,setPages]=useState<BioRow[]>([]);
  const [target,setTarget]=useState("");
  const [source,setSource]=useState("");
  const [foreground,setForeground]=useState("#111827");
  const [background,setBackground]=useState("#FFFFFF");
  const [image,setImage]=useState("");
  const [busy,setBusy]=useState(false);
  const origin=typeof window!=="undefined"?window.location.origin:"https://autodarkia.lovable.app";

  useEffect(()=>{void Promise.all([
    supabase.from("short_links" as any).select("id,code,title").order("created_at",{ascending:false}),
    supabase.from("bio_pages" as any).select("id,slug,name").order("created_at",{ascending:false}),
  ]).then(([a,b])=>{setLinks((a.data??[]) as LinkRow[]);setPages((b.data??[]) as BioRow[]);});},[]);

  useEffect(()=>{
    if(!target.trim()){setImage("");setBusy(false);return;}
    let active=true;
    setBusy(true);
    QRCode.toDataURL(target,{width:640,margin:3,errorCorrectionLevel:"H",color:{dark:foreground,light:background}})
      .then(url=>{if(active)setImage(url);})
      .catch(()=>{if(active){setImage("");toast.error("Não foi possível gerar o QR Code.");}})
      .finally(()=>{if(active)setBusy(false);});
    return ()=>{active=false;};
  },[target,foreground,background]);

  function choose(value:string){
    setSource(value);
    if(value.startsWith("link:")){const item=links.find(x=>x.id===value.slice(5));if(item)setTarget(origin+"/r/"+item.code);}
    else if(value.startsWith("page:")){const item=pages.find(x=>x.id===value.slice(5));if(item)setTarget(origin+"/p/"+item.slug);}
    else if(value==="")setTarget("");
  }
  async function copyTarget(){try{await navigator.clipboard.writeText(target);toast.success("Endereço copiado.");}catch{toast.error("Não foi possível copiar.");}}
  function download(){if(!image)return;const a=document.createElement("a");a.href=image;a.download="autodark-qr-code.png";a.click();}

  return <section className="grid gap-5 lg:grid-cols-[1fr_340px]">
    <div className="space-y-4 rounded-xl border bg-card p-5">
      <div><h2 className="text-xl font-semibold">Criar QR Code</h2><p className="subtitle mt-1">Transforme qualquer endereço em um QR Code pronto para compartilhar ou imprimir.</p></div>
      <label className="block space-y-1 text-sm">Usar um link ou página da AutoDark
        <select className="h-10 w-full rounded-md border border-input bg-background px-3" value={source} onChange={e=>choose(e.target.value)}>
          <option value="">Informar endereço manualmente</option>
          {links.length>0&&<optgroup label="Links encurtados">{links.map(x=><option key={x.id} value={"link:"+x.id}>{x.title||x.code}</option>)}</optgroup>}
          {pages.length>0&&<optgroup label="Páginas Link na Bio">{pages.map(x=><option key={x.id} value={"page:"+x.id}>{x.name} · /p/{x.slug}</option>)}</optgroup>}
        </select>
      </label>
      <label className="block space-y-1 text-sm">Endereço do QR Code<Input value={target} onChange={e=>{setSource("");setTarget(e.target.value);}} placeholder="https://seusite.com ou https://..."/></label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex items-center justify-between gap-3 rounded-lg border p-3 text-sm">Cor do QR Code <input aria-label="Cor do QR Code" type="color" value={foreground} onChange={e=>setForeground(e.target.value)} className="h-9 w-12 cursor-pointer border-0 bg-transparent"/></label>
        <label className="flex items-center justify-between gap-3 rounded-lg border p-3 text-sm">Cor de fundo <input aria-label="Cor de fundo" type="color" value={background} onChange={e=>setBackground(e.target.value)} className="h-9 w-12 cursor-pointer border-0 bg-transparent"/></label>
      </div>
      <p className="text-xs text-muted-foreground">O arquivo é gerado em alta resolução (640 × 640), com correção de erros alta e pronto para impressão.</p>
      <div className="flex flex-wrap gap-2"><Button onClick={download} disabled={!image||busy}><Download size={16}/> Baixar PNG</Button><Button variant="outline" onClick={()=>void copyTarget()} disabled={!target}><Copy size={16}/> Copiar endereço</Button></div>
    </div>
    <div className="flex min-h-[340px] flex-col items-center justify-center rounded-xl border bg-card p-5 text-center">
      {image?<><img src={image} alt="QR Code gerado" className="w-full max-w-[260px] rounded-lg"/><strong className="mt-4">Seu QR Code está pronto</strong><p className="mt-1 max-w-full break-all text-xs text-muted-foreground">{target}</p></>:<><QrCode size={54} className="text-muted-foreground"/><strong className="mt-4">Prévia do QR Code</strong><p className="mt-1 text-sm text-muted-foreground">{busy?"Gerando QR Code…":"Informe um endereço para visualizar."}</p></>}
    </div>
  </section>;
}
