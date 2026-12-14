import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

type Page={slug:string;name:string;headline:string;description:string;avatar_url:string;background_color:string;text_color:string;button_color:string;links:{label:string;url:string}[];is_published:boolean};
export function BioPagePublic({slug}:{slug:string}){
  const [page,setPage]=useState<Page|null>(null);
  const [loading,setLoading]=useState(true);
  useEffect(()=>{let active=true;void (async()=>{const {data}=await supabase.from("bio_pages" as any).select("slug,name,headline,description,avatar_url,background_color,text_color,button_color,links,is_published").eq("slug",slug).eq("is_published",true).maybeSingle();if(!active)return;setPage(data as Page|null);setLoading(false);if(data)void supabase.rpc("record_bio_page_view" as any,{p_slug:slug});})();return()=>{active=false;};},[slug]);
  if(loading)return <main className="flex min-h-screen items-center justify-center bg-background text-foreground">Carregando página…</main>;
  if(!page)return <main className="flex min-h-screen flex-col items-center justify-center gap-2 bg-background px-5 text-center text-foreground"><h1 className="text-2xl font-bold">Página não encontrada</h1><p className="text-muted-foreground">Este endereço não existe ou não está publicado.</p></main>;
  return <main className="flex min-h-screen justify-center px-5 py-12" style={{backgroundColor:page.background_color,color:page.text_color}}><div className="my-auto w-full max-w-md text-center">{page.avatar_url&&<img src={page.avatar_url} alt="" className="mx-auto mb-5 h-24 w-24 rounded-full object-cover"/>}<h1 className="text-2xl font-bold">{page.headline||page.name}</h1>{page.description&&<p className="mt-3 whitespace-pre-wrap text-sm opacity-80">{page.description}</p>}<div className="mt-8 space-y-3">{(page.links??[]).map((link,i)=><a key={i} href={link.url} target="_blank" rel="noopener noreferrer" className="block rounded-xl px-5 py-4 text-center font-semibold shadow-sm transition hover:opacity-90" style={{backgroundColor:page.button_color,color:"#FFFFFF"}}>{link.label}</a>)}</div><p className="mt-10 text-xs opacity-50">Criado com AutoDark</p></div></main>;
}
