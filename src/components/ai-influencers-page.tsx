import { useCallback, useEffect, useState } from "react";
import { Bot, Plus, RefreshCw, Sparkles, Video, Download, Trash2, WandSparkles, Image as ImageIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { WorkspaceShell } from "@/components/workspace-shell";
import { CreditCostHint } from "@/components/credit-widgets";
import type { WorkspaceData } from "@/lib/workspace";

type Influencer = { id:string; name:string; description:string; visual_prompt:string; image_path:string|null; avatar_status:"training"|"ready"|"failed"; created_at:string };
type AdVideo = { id:string; influencer_id:string; product_name:string; product_description:string; script:string; aspect_ratio:string; duration_seconds:number; status:"queued"|"processing"|"completed"|"failed"; provider_video_id:string|null; video_path:string|null; error_message:string|null; created_at:string };
type Usage = { is_admin:boolean; plan:string; video_seconds_used:number; video_seconds_limit:number; characters_used:number; characters_limit:number };
type Tab = "characters"|"studio"|"library";
const endpoint = "https://txvnpvemxluwpzbvaftc.supabase.co/functions/v1/ai-influencers";

export function AIInfluencersPage({data}:{data:WorkspaceData}) {
  const [tab,setTab]=useState<Tab>("characters");
  const [characters,setCharacters]=useState<Influencer[]>([]);
  const [videos,setVideos]=useState<AdVideo[]>([]);
  const [selected,setSelected]=useState("");
  const [loading,setLoading]=useState(true);
  const [saving,setSaving]=useState(false);
  const [name,setName]=useState("");
  const [description,setDescription]=useState("");
  const [visualPrompt,setVisualPrompt]=useState("");
  const [showCreate,setShowCreate]=useState(false);
  const [productName,setProductName]=useState("");
  const [productDescription,setProductDescription]=useState("");
  const [tone,setTone]=useState("natural, próximo e persuasivo");
  const [script,setScript]=useState("");
  const [aspectRatio,setAspectRatio]=useState("9:16");
  const [duration,setDuration]=useState("5");
  const [scriptLoading,setScriptLoading]=useState(false);
  const [imageUrls,setImageUrls]=useState<Record<string,string>>({});
  const [videoUrls,setVideoUrls]=useState<Record<string,string>>({});
  const [usage,setUsage]=useState<Usage|null>(null);
  const active=characters.find(c=>c.id===selected)??characters[0];

  const invoke=async(body:Record<string,unknown>)=>{
    const {data:sessionData}=await supabase.auth.getSession();
    const token=sessionData.session?.access_token;
    if(!token)throw new Error("Sua sessão expirou. Entre novamente.");
    const response=await fetch(endpoint,{method:"POST",headers:{authorization:"Bearer "+token,"content-type":"application/json"},body:JSON.stringify(body)});
    const result=await response.json().catch(()=>({}));
    if(!response.ok)throw new Error(result.error||"Não foi possível concluir a solicitação.");
    return result;
  };
  const load=useCallback(async()=>{
    setLoading(true);
    const [chars,ads,quota]=await Promise.all([
      supabase.from("ai_influencers" as any).select("id,name,description,visual_prompt,image_path,avatar_status,created_at").order("created_at",{ascending:false}),
      supabase.from("ai_influencer_videos" as any).select("id,influencer_id,product_name,product_description,script,aspect_ratio,duration_seconds,status,provider_video_id,video_path,error_message,created_at").order("created_at",{ascending:false}).limit(100),
      invoke({action:"get_usage"}).catch(()=>null),
    ]);
    if(chars.error)toast.error("Não foi possível carregar seus personagens.");
    if(ads.error)toast.error("Não foi possível carregar seus vídeos.");
    const charList=(chars.data??[]) as Influencer[];
    const videoList=(ads.data??[]) as AdVideo[];
    setCharacters(charList);setVideos(videoList);
    if(!selected&&charList[0])setSelected(charList[0].id);
    if(quota?.usage)setUsage(quota.usage);
    const [signedImages,signedVideos]=await Promise.all([
      charList.filter(c=>c.image_path).map(async c=>{const {data:asset}=await supabase.storage.from("autodark-media").createSignedUrl(c.image_path!,3600);return [c.id,asset?.signedUrl??""] as const;}),
      videoList.filter(v=>v.video_path).map(async v=>{const {data:asset}=await supabase.storage.from("autodark-media").createSignedUrl(v.video_path!,3600);return [v.id,asset?.signedUrl??""] as const;}),
    ]);
    setImageUrls(Object.fromEntries(signedImages));setVideoUrls(Object.fromEntries(signedVideos));
    setLoading(false);
  },[selected]);
  useEffect(()=>{void load();},[load]);

  async function createCharacter(){
    if(name.trim().length<2||visualPrompt.trim().length<20){toast.error("Informe o nome e descreva melhor a aparência.");return;}
    setSaving(true);
    try{
      const result=await invoke({action:"create_character",name,description,visual_prompt:visualPrompt});window.dispatchEvent(new Event("autodark:credits-updated"));
      toast.success("Personagem enviado para criação. Isso pode levar alguns minutos.");
      setName("");setDescription("");setVisualPrompt("");setShowCreate(false);setSelected(result.character.id);
      await load();
    }catch(e){toast.error(e instanceof Error?e.message:"Falha ao criar personagem.");}
    finally{setSaving(false);}
  }
  async function refreshCharacter(character:Influencer){
    try{const result=await invoke({action:"refresh_character",influencer_id:character.id});toast.success(result.character.avatar_status==="ready"?"Personagem pronto!":"O personagem ainda está sendo criado.");await load();}
    catch(e){toast.error(e instanceof Error?e.message:"Não foi possível atualizar.");}
  }
  async function generateScript(){
    if(productName.trim().length<2||productDescription.trim().length<10){toast.error("Informe o produto e suas características.");return;}
    setScriptLoading(true);
    try{const result=await invoke({action:"generate_script",product_name:productName,product_description:productDescription,tone});window.dispatchEvent(new Event("autodark:credits-updated"));setScript(result.script);toast.success("Roteiro criado. Revise antes de gerar o vídeo.");}
    catch(e){toast.error(e instanceof Error?e.message:"Não foi possível criar o roteiro.");}
    finally{setScriptLoading(false);}
  }
  async function createVideo(){
    if(!active||!script.trim())return;
    setSaving(true);
    try{await invoke({action:"create_video",influencer_id:active.id,product_name:productName,product_description:productDescription,script,aspect_ratio:aspectRatio,duration_seconds:Number(duration)});window.dispatchEvent(new Event("autodark:credits-updated"));toast.success("Vídeo enviado para geração.");setTab("library");await load();}
    catch(e){toast.error(e instanceof Error?e.message:"Não foi possível iniciar o vídeo.");}
    finally{setSaving(false);}
  }
  async function refreshVideo(video:AdVideo){
    try{const result=await invoke({action:"refresh_video",video_id:video.id});toast.success(result.video.status==="completed"?"Vídeo finalizado e salvo na sua biblioteca.":"A geração ainda está em andamento.");await load();}
    catch(e){toast.error(e instanceof Error?e.message:"Não foi possível consultar o vídeo.");}
  }
  async function deleteCharacter(character:Influencer){
    if(!window.confirm("Excluir este personagem e seus vídeos?"))return;
    const {error}=await supabase.from("ai_influencers" as any).delete().eq("id",character.id);
    if(error){toast.error("Não foi possível excluir.");return;}
    if(selected===character.id)setSelected("");toast.success("Personagem excluído.");await load();
  }
  const tabs:{id:Tab;label:string;icon:any}[]=[{id:"characters",label:"Meus personagens",icon:Bot},{id:"studio",label:"Criar publicidade",icon:WandSparkles},{id:"library",label:"Vídeos gerados",icon:Video}];
  const secondsLeft=usage?.video_seconds_limit===-1?"Ilimitado":usage?Math.max(0,usage.video_seconds_limit-usage.video_seconds_used):"—";
  const selectedDuration=Number(duration);
  return <WorkspaceShell data={data}><main className="mx-auto max-w-6xl space-y-6">
    <header className="flex flex-wrap items-end justify-between gap-3"><div><span className="eyebrow">ESTÚDIO CRIATIVO</span><h1 className="mt-2 text-3xl font-bold">Influenciadores IA</h1><p className="subtitle mt-2">Crie personagens virtuais e transforme produtos em vídeos de divulgação.</p></div><Button variant="outline" onClick={()=>void load()} disabled={loading}><RefreshCw size={16}/> Atualizar</Button></header>
    <div className="rounded-xl border bg-card p-4 flex flex-wrap items-center justify-between gap-3"><div><strong>Tempo de vídeo disponível neste mês</strong><p className="text-sm text-muted-foreground">{usage?.is_admin?"Acesso administrativo ilimitado":usage?usage.video_seconds_used+" de "+usage.video_seconds_limit+" segundos utilizados neste mês":"Consultando limite…"}</p></div><div className="text-right"><span className="text-2xl font-bold">{secondsLeft}</span><p className="text-xs text-muted-foreground">segundos disponíveis</p></div></div>
    <nav className="flex flex-wrap gap-2">{tabs.map(t=><Button key={t.id} variant={tab===t.id?"default":"outline"} size="sm" onClick={()=>setTab(t.id)}><t.icon size={15}/>{t.label}</Button>)}</nav>
    {tab==="characters"&&<section className="space-y-4"><div className="flex items-center justify-between gap-3"><div><h2 className="text-xl font-semibold">Seus influenciadores</h2><p className="subtitle">Personagens fictícios com identidade visual própria.</p></div><div className="flex flex-col items-end gap-1"><CreditCostHint feature="character_generation"/><Button onClick={()=>setShowCreate(v=>!v)} disabled={!!usage&&usage.characters_limit!==-1&&usage.characters_used>=usage.characters_limit}><Plus size={16}/> Criar personagem</Button></div></div>
      {showCreate&&<div className="rounded-xl border bg-card p-5 space-y-3"><h3 className="font-semibold">Novo influenciador virtual</h3><label className="block space-y-1 text-sm">Nome do personagem<Input value={name} onChange={e=>setName(e.target.value)} placeholder="Ex.: Marina Costa"/></label><label className="block space-y-1 text-sm">Personalidade e estilo<Textarea rows={3} value={description} onChange={e=>setDescription(e.target.value)} placeholder="Ex.: comunicativa, divertida, especialista em beleza…"/></label><label className="block space-y-1 text-sm">Aparência física e visual<Input value={visualPrompt} onChange={e=>setVisualPrompt(e.target.value)} placeholder="Ex.: mulher adulta, cabelo castanho ondulado, olhos castanhos, estilo casual elegante…"/></label><p className="text-xs text-muted-foreground">Crie apenas personagens fictícios adultos. Não use a aparência de pessoas reais sem autorização.</p><div className="flex justify-end gap-2"><Button variant="outline" onClick={()=>setShowCreate(false)}>Cancelar</Button><Button onClick={()=>void createCharacter()} disabled={saving}><Sparkles size={16}/> Gerar personagem</Button></div></div>}
      {loading?<p className="py-8 text-center text-muted-foreground">Carregando…</p>:characters.length===0?<div className="rounded-xl border border-dashed p-10 text-center"><Bot className="mx-auto mb-3" size={28}/><strong>Você ainda não criou um influenciador</strong><p className="subtitle mt-1">Descreva a aparência e crie seu primeiro personagem virtual.</p></div>:<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{characters.map(character=><article key={character.id} className={`overflow-hidden rounded-xl border bg-card ${selected===character.id?"border-primary":""}`}><button type="button" className="block w-full text-left" onClick={()=>setSelected(character.id)}>{imageUrls[character.id]?<img src={imageUrls[character.id]} alt={character.name} className="aspect-[4/5] w-full object-cover"/>:<div className="flex aspect-[4/5] items-center justify-center bg-muted"><ImageIcon/></div>}<div className="space-y-1 p-3"><strong>{character.name}</strong><p className="text-xs text-muted-foreground">{character.description||character.visual_prompt}</p><span className="text-xs">{character.avatar_status==="ready"?"Pronto para gravar":character.avatar_status==="failed"?"Falha na criação":"Criando personagem…"}</span></div></button><div className="flex justify-between gap-2 border-t p-3"><Button size="sm" variant="outline" onClick={()=>void refreshCharacter(character)}><RefreshCw size={14}/> Verificar</Button><Button size="sm" variant="ghost" onClick={()=>void deleteCharacter(character)}><Trash2 size={14}/></Button></div></article>)}</div>}
    </section>}
    {tab==="studio"&&<section className="grid gap-5 lg:grid-cols-[0.9fr_1.1fr]"><div className="space-y-4 rounded-xl border bg-card p-5"><div><h2 className="text-xl font-semibold">Produto da campanha</h2><p className="subtitle">Conte o que será divulgado.</p></div><label className="block space-y-1 text-sm">Influenciador<select className="w-full rounded-lg border bg-background p-3" value={active?.id??""} onChange={e=>setSelected(e.target.value)}>{characters.map(c=><option key={c.id} value={c.id}>{c.name} {c.avatar_status==="ready"?"· pronto":"· criando"}</option>)}</select></label><label className="block space-y-1 text-sm">Nome do produto<Input value={productName} onChange={e=>setProductName(e.target.value)} placeholder="Ex.: Perfume Aurora"/></label><label className="block space-y-1 text-sm">Características e informações<Textarea rows={5} value={productDescription} onChange={e=>setProductDescription(e.target.value)} placeholder="Descreva os benefícios reais, diferenciais, público e preço se desejar…"/></label><label className="block space-y-1 text-sm">Tom da divulgação<select className="w-full rounded-lg border bg-background p-3" value={tone} onChange={e=>setTone(e.target.value)}><option>natural, próximo e persuasivo</option><option>animado e descontraído</option><option>elegante e sofisticado</option><option>direto e comercial</option><option>educativo e demonstrativo</option></select></label><div className="space-y-2"><CreditCostHint feature="script_generation"/><Button className="w-full" onClick={()=>void generateScript()} disabled={scriptLoading}><Sparkles size={16}/>{scriptLoading?"Criando roteiro…":"Criar roteiro com IA"}</Button></div></div><div className="space-y-4 rounded-xl border bg-card p-5"><div><h2 className="text-xl font-semibold">Roteiro e vídeo</h2><p className="subtitle">Revise a fala antes de gerar o vídeo.</p></div><label className="block space-y-1 text-sm">Roteiro editável<Textarea rows={12} value={script} onChange={e=>setScript(e.target.value)} placeholder="Seu roteiro aparecerá aqui…"/></label><label className="block space-y-1 text-sm">Formato do vídeo<select className="w-full rounded-lg border bg-background p-3" value={aspectRatio} onChange={e=>setAspectRatio(e.target.value)}><option value="9:16">Vertical 9:16 · Reels e Shorts</option><option value="1:1">Quadrado 1:1</option><option value="16:9">Horizontal 16:9</option></select></label><label className="block space-y-1 text-sm">Duração<select className="w-full rounded-lg border bg-background p-3" value={duration} onChange={e=>setDuration(e.target.value)}><option value="5">5 segundos</option><option value="10">10 segundos</option><option value="15">15 segundos</option></select></label>{active&&<p className="text-xs text-muted-foreground">Personagem selecionado: {active.name} · {active.avatar_status==="ready"?"pronto":"ainda em criação"}</p>}<div className="space-y-2"><CreditCostHint feature="video_generation" quantity={selectedDuration}/><Button className="w-full" onClick={()=>void createVideo()} disabled={saving||!active||active.avatar_status!=="ready"||script.trim().length<10||!!usage&&usage.video_seconds_limit!==-1&&usage.video_seconds_used+selectedDuration>usage.video_seconds_limit}><Video size={16}/>{saving?"Enviando…":"Gerar vídeo com influenciador"}</Button></div><p className="text-xs text-muted-foreground">O custo em créditos é calculado pela duração escolhida. Gerações que falharem têm os créditos devolvidos.</p></div></section>}
    {tab==="library"&&<section className="space-y-4"><div><h2 className="text-xl font-semibold">Seus vídeos</h2><p className="subtitle">Consulte o andamento e abra os vídeos finalizados.</p></div>{videos.length===0?<div className="rounded-xl border border-dashed p-8 text-center text-muted-foreground">Nenhum vídeo gerado ainda.</div>:<div className="grid gap-4 md:grid-cols-2">{videos.map(video=><article key={video.id} className="space-y-3 rounded-xl border bg-card p-4"><div className="flex items-start justify-between gap-3"><div><strong>{video.product_name}</strong><p className="text-xs text-muted-foreground">{characters.find(c=>c.id===video.influencer_id)?.name??"Influenciador"} · {new Date(video.created_at).toLocaleString("pt-BR")}</p></div><span className="text-xs">{video.status==="completed"?"Concluído":video.status==="failed"?"Falhou":"Processando"}</span></div>{videoUrls[video.id]?<video controls className="aspect-video w-full rounded-lg bg-black" src={videoUrls[video.id]}/>:<div className="flex aspect-video items-center justify-center rounded-lg bg-muted text-sm text-muted-foreground">{video.status==="failed"?(video.error_message||"Não foi possível gerar."):"Vídeo em processamento…"}</div>}{video.status==="processing"&&<Button size="sm" variant="outline" onClick={()=>void refreshVideo(video)}><RefreshCw size={14}/> Atualizar status</Button>}{videoUrls[video.id]&&<a href={videoUrls[video.id]} download className="inline-flex items-center gap-2 text-sm text-primary"><Download size={15}/> Baixar vídeo</a>}</article>)}</div>}</section>}
  </main></WorkspaceShell>;
}
