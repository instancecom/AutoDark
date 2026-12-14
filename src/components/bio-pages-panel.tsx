import { useCallback, useEffect, useState } from "react";
import { Copy, ExternalLink, Plus, QrCode, Trash2, Eye, Save, Link2 } from "lucide-react";
import QRCode from "qrcode";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";

type BioLink={label:string;url:string};
type BioPage={id:string;slug:string;name:string;headline:string;description:string;avatar_url:string;background_color:string;text_color:string;button_color:string;links:BioLink[];is_published:boolean;views_count:number};
const empty=()=>({name:"Minha página",slug:"minha-pagina",headline:"Encontre tudo em um só lugar",description:"",avatar_url:"",background_color:"#101827",text_color:"#FFFFFF",button_color:"#7C3AED",links:[{label:"Meu site",url:"https://"}],is_published:false});
const slugify=(v:string)=>v.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,40);

export function BioPagesPanel(){
  const [pages,setPages]=useState<BioPage[]>([]);
  const [form,setForm]=useState(empty());
  const [editing,setEditing]=useState("");
  const [open,setOpen]=useState(false);
  const [saving,setSaving]=useState(false);
  const origin=typeof window!=="undefined"?window.location.origin:"https://autodarkia.lovable.app";
  const load=useCallback(async()=>{const {data,error}=await supabase.from("bio_pages" as any).select("*").order("created_at",{ascending:false});if(error){toast.error("Não foi possível carregar suas páginas.");return;}setPages((data??[]) as BioPage[]);},[]);
  useEffect(()=>{void load();},[load]);
  function update<K extends keyof ReturnType<typeof empty>>(key:K,value:ReturnType<typeof empty>[K]){setForm(old=>({...old,[key]:value}));}
  function updateLink(index:number,key:keyof BioLink,value:string){setForm(old=>({...old,links:old.links.map((item,i)=>i===index?{...item,[key]:value}:item)}));}
  function startNew(){setEditing("");setForm(empty());setOpen(true);}
  function startEdit(page:BioPage){setEditing(page.id);setForm({name:page.name,slug:page.slug,headline:page.headline,description:page.description,avatar_url:page.avatar_url,background_color:page.background_color,text_color:page.text_color,button_color:page.button_color,links:Array.isArray(page.links)?page.links:[],is_published:page.is_published});setOpen(true);}
  async function save(){const slug=slugify(form.slug||form.name);if(slug.length<3){toast.error("O endereço precisa ter pelo menos 3 caracteres.");return;}const cleanLinks=form.links.filter(x=>x.label.trim()&&/^https?:\/\//i.test(x.url.trim())).map(x=>({label:x.label.trim(),url:x.url.trim()}));if(!cleanLinks.length){toast.error("Adicione pelo menos um botão com URL válida.");return;}if(form.avatar_url.trim()&&!/^https?:\/\//i.test(form.avatar_url)){toast.error("A imagem precisa ter um endereço https:// válido.");return;}setSaving(true);const {data:user}=await supabase.auth.getUser();const payload={...form,slug,links:cleanLinks,user_id:user.user?.id};const query=editing?supabase.from("bio_pages" as any).update(payload).eq("id",editing):supabase.from("bio_pages" as any).insert(payload);const {error}=await query;setSaving(false);if(error){toast.error(error.code==="23505"?"Esse endereço já está sendo usado. Escolha outro.":"Não foi possível salvar a página.");return;}toast.success("Página salva.");setOpen(false);await load();}
  async function toggle(page:BioPage){const {error}=await supabase.from("bio_pages" as any).update({is_published:!page.is_published}).eq("id",page.id);if(error)toast.error("Não foi possível atualizar a página.");else{toast.success(page.is_published?"Página despublicada.":"Página publicada.");await load();}}
  async function remove(page:BioPage){if(!window.confirm("Excluir esta página e seu endereço público?"))return;const {error}=await supabase.from("bio_pages" as any).delete().eq("id",page.id);if(error)toast.error("Não foi possível excluir.");else{toast.success("Página excluída.");await load();}}
  async function copy(value:string){try{await navigator.clipboard.writeText(value);toast.success("Endereço copiado.");}catch{toast.error("Não foi possível copiar.");}}
  async function downloadQr(page:BioPage){try{const url=await QRCode.toDataURL(origin+"/p/"+page.slug,{width:640,margin:3,errorCorrectionLevel:"H"});const a=document.createElement("a");a.href=url;a.download="qr-"+page.slug+".png";a.click();}catch{toast.error("Não foi possível gerar o QR Code.");}}
  return <section className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-semibold">Criador de páginas e Link na Bio</h2><p className="subtitle mt-1">Monte uma página com seus principais links e compartilhe um único endereço.</p></div><Button onClick={startNew}><Plus size={16}/> Criar página</Button></div>
    {open&&<div className="space-y-5 rounded-xl border bg-card p-5">
      <div className="flex items-center justify-between"><h3 className="text-lg font-semibold">{editing?"Editar página":"Nova página"}</h3><Button variant="ghost" size="sm" onClick={()=>setOpen(false)}>Fechar</Button></div>
      <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2"><label className="space-y-1 text-sm">Nome interno<Input value={form.name} onChange={e=>update("name",e.target.value)}/></label><label className="space-y-1 text-sm">Endereço personalizado<Input value={form.slug} onChange={e=>update("slug",slugify(e.target.value))}/></label></div>
          <label className="block space-y-1 text-sm">Título principal<Input value={form.headline} onChange={e=>update("headline",e.target.value)} placeholder="Seu nome ou sua marca"/></label>
          <label className="block space-y-1 text-sm">Descrição<Textarea rows={2} value={form.description} onChange={e=>update("description",e.target.value)} placeholder="Uma breve apresentação"/></label>
          <label className="block space-y-1 text-sm">URL da foto ou logotipo<Input value={form.avatar_url} onChange={e=>update("avatar_url",e.target.value)} placeholder="https://..."/></label>
          <div className="space-y-3"><div className="flex items-center justify-between"><strong className="text-sm">Botões e links</strong><Button size="sm" variant="outline" onClick={()=>update("links",[...form.links,{label:"Novo link",url:"https://"}])}><Plus size={14}/> Adicionar</Button></div>
            {form.links.map((item,index)=><div key={index} className="grid gap-2 rounded-lg border p-3 sm:grid-cols-[1fr_1.4fr_auto]"><Input aria-label="Texto do botão" value={item.label} onChange={e=>updateLink(index,"label",e.target.value)} placeholder="Texto do botão"/><Input aria-label="Endereço do botão" value={item.url} onChange={e=>updateLink(index,"url",e.target.value)} placeholder="https://..."/><Button size="icon" variant="ghost" aria-label="Remover link" onClick={()=>update("links",form.links.filter((_,i)=>i!==index))}><Trash2 size={15}/></Button></div>)}
          </div>
          <div className="grid gap-3 sm:grid-cols-3">{([{key:"background_color",label:"Fundo"},{key:"text_color",label:"Texto"},{key:"button_color",label:"Botões"}] as const).map(item=><label key={item.key} className="flex items-center justify-between rounded-lg border p-3 text-sm">{item.label}<input type="color" value={form[item.key]} onChange={e=>update(item.key,e.target.value)} className="h-8 w-10 cursor-pointer border-0 bg-transparent"/></label>)}</div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.is_published} onChange={e=>update("is_published",e.target.checked)}/> Publicar página ao salvar</label>
          <div className="flex justify-end gap-2"><Button variant="outline" onClick={()=>setOpen(false)}>Cancelar</Button><Button onClick={()=>void save()} disabled={saving}><Save size={15}/>{saving?"Salvando…":"Salvar página"}</Button></div>
        </div>
        <div className="rounded-xl border p-4" style={{backgroundColor:form.background_color,color:form.text_color}}><div className="mx-auto flex max-w-[220px] flex-col items-center text-center">{form.avatar_url?<img src={form.avatar_url} alt="" className="mb-3 h-16 w-16 rounded-full object-cover"/>:<div className="mb-3 flex h-16 w-16 items-center justify-center rounded-full bg-white/10"><Link2/></div>}<strong>{form.headline||form.name}</strong><p className="my-2 text-xs opacity-80">{form.description}</p><div className="mt-2 w-full space-y-2">{form.links.map((item,i)=><div key={i} className="rounded-lg px-3 py-2 text-sm font-semibold" style={{backgroundColor:form.button_color,color:"#FFFFFF"}}>{item.label||"Seu link"}</div>)}</div></div><p className="mt-5 text-center text-[10px] opacity-60">Prévia da página</p></div>
      </div>
    </div>}
    {pages.length===0&&!open?<div className="rounded-xl border border-dashed p-10 text-center"><Link2 className="mx-auto mb-3"/><strong>Crie sua primeira página</strong><p className="subtitle mt-1">Reúna seus links em uma página personalizada.</p></div>:<div className="grid gap-3 md:grid-cols-2">{pages.map(page=><article key={page.id} className="space-y-3 rounded-xl border bg-card p-4"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><strong className="block truncate">{page.name}</strong><a className="text-sm text-primary hover:underline" href={origin+"/p/"+page.slug} target="_blank" rel="noreferrer">{origin+"/p/"+page.slug}</a></div><span className="rounded-full bg-muted px-2 py-1 text-xs">{page.is_published?"Publicado":"Rascunho"}</span></div><div className="flex items-center gap-2 text-xs text-muted-foreground"><Eye size={14}/>{page.views_count} visualizações · {page.links?.length??0} botões</div><div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" onClick={()=>startEdit(page)}>Editar</Button><Button size="sm" variant="outline" onClick={()=>void toggle(page)}>{page.is_published?"Despublicar":"Publicar"}</Button><Button size="sm" variant="outline" onClick={()=>void copy(origin+"/p/"+page.slug)}><Copy size={14}/> Copiar</Button><Button size="sm" variant="outline" onClick={()=>void downloadQr(page)}><QrCode size={14}/> QR Code</Button><Button size="icon" variant="ghost" aria-label="Abrir página" onClick={()=>window.open(origin+"/p/"+page.slug,"_blank","noopener,noreferrer")}><ExternalLink size={15}/></Button><Button size="icon" variant="ghost" aria-label="Excluir página" onClick={()=>void remove(page)}><Trash2 size={15}/></Button></div></article>)}</div>}
  </section>;
}
