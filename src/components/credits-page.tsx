import { useCallback, useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, Coins, History, RefreshCw, Sparkles, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { WorkspaceShell } from "@/components/workspace-shell";
import { supabase } from "@/integrations/supabase/client";
import type { WorkspaceData } from "@/lib/workspace";

type CreditHistory = { entry_type: string; amount: number; balance_after: number; description: string; created_at: string };
type CreditWallet = { plan: string; allowance: number; balance: number; used: number; month: string; history: CreditHistory[]; costs?: Array<{provider:string;feature:string;unit:string;credit_cost_per_unit:number}> };

function useCreditWallet(userId?: string) {
  const [wallet,setWallet] = useState<CreditWallet|null>(null);
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState("");
  const load = useCallback(async () => {
    if (!userId) return;
    setLoading(true); setError("");
    const {data,error:rpcError} = await supabase.rpc("get_my_api_credits" as any);
    if (rpcError) setError("Não foi possível carregar seus créditos. A carteira será disponibilizada após a atualização do banco.");
    else setWallet(data as CreditWallet);
    setLoading(false);
  },[userId]);
  useEffect(()=>{void load();},[load]);
  return {wallet,loading,error,refresh:load};
}

export function CreditsPage({data}:{data:WorkspaceData}) {
  const {wallet,loading,error,refresh} = useCreditWallet(data.userId);
  const history = wallet?.history??[];
  const monthLabel = wallet?.month ? new Date(wallet.month+"T12:00:00").toLocaleDateString("pt-BR",{month:"long",year:"numeric"}) : "Este mês";
  return <WorkspaceShell data={data}><main className="mx-auto max-w-5xl space-y-6">
    <header className="flex flex-wrap items-end justify-between gap-3"><div><Button asChild variant="ghost" size="sm" className="mb-2 -ml-2"><Link to="/dashboard"><ArrowLeft size={15}/> Voltar ao painel</Link></Button><span className="eyebrow">CONSUMO DE IA</span><h1 className="mt-2 text-3xl font-bold">Seus créditos</h1><p className="subtitle mt-2">Acompanhe seu saldo e veja onde seus créditos estão sendo utilizados.</p></div><Button variant="outline" onClick={()=>void refresh()} disabled={loading}><RefreshCw size={15}/> Atualizar</Button></header>
    {error&&<div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm">{error}</div>}
    <section className="rounded-2xl border bg-card p-5 sm:p-7">
      <div className="flex items-center justify-between gap-3"><div className="flex items-center gap-2 text-sm text-muted-foreground"><Zap size={17}/> Saldo disponível</div><span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">{wallet?.plan==="complete"?"Plano Complete":"Plano Free"}</span></div>
      <div className="mt-3 flex flex-wrap items-baseline gap-2"><strong className="text-5xl font-bold tracking-tight tabular-nums">{loading?"—":Number(wallet?.balance??0).toLocaleString("pt-BR",{maximumFractionDigits:0})}</strong><span className="text-sm text-muted-foreground">créditos</span></div>
      <div className="mt-6 grid gap-3 sm:grid-cols-3"><div className="rounded-xl bg-muted/50 p-3"><span className="text-xs text-muted-foreground">Créditos mensais</span><strong className="mt-1 block text-xl tabular-nums">{Number(wallet?.allowance??0).toLocaleString("pt-BR")}</strong></div><div className="rounded-xl bg-muted/50 p-3"><span className="text-xs text-muted-foreground">Utilizados</span><strong className="mt-1 block text-xl tabular-nums">{Number(wallet?.used??0).toLocaleString("pt-BR",{maximumFractionDigits:0})}</strong></div><div className="rounded-xl bg-muted/50 p-3"><span className="text-xs text-muted-foreground">Ciclo atual</span><strong className="mt-1 block text-base capitalize">{monthLabel}</strong></div></div>
      <p className="mt-4 text-xs text-muted-foreground">Os créditos são renovados automaticamente a cada mês. Operações que falham têm os créditos reservados devolvidos.</p>
    </section>
    <section className="rounded-2xl border bg-card p-5">
      <div className="mb-4 flex items-center gap-2"><History size={18}/><div><h2 className="font-semibold">Histórico de consumo</h2><p className="text-xs text-muted-foreground">Movimentações dos seus créditos neste ciclo.</p></div></div>
      {loading?<p className="py-8 text-center text-sm text-muted-foreground">Carregando histórico…</p>:history.length===0?<div className="py-10 text-center"><Sparkles className="mx-auto mb-2 text-muted-foreground" size={25}/><p className="font-medium">Você ainda não utilizou créditos.</p><p className="mt-1 text-sm text-muted-foreground">Quando utilizar uma função de IA, o consumo aparecerá aqui.</p></div>:<div className="divide-y divide-border">{history.map((item,index)=><div key={index} className="flex flex-wrap items-center justify-between gap-3 py-3"><div><p className="text-sm font-medium">{item.description==="video_generation"?"Geração de vídeo":item.description==="character_generation"?"Geração de personagem":item.description==="script_generation"?"Criação de roteiro":item.description==="caption_variations"?"Variação de legendas":item.description==="chatbot_messages"?"Assistente IA":item.description==="email_marketing"?"Campanha de e-mail":item.description}</p><p className="text-xs text-muted-foreground">{new Date(item.created_at).toLocaleString("pt-BR")}</p></div><strong className={Number(item.amount)<0?"text-foreground":"text-emerald-500"}>{Number(item.amount)>0?"+":""}{Number(item.amount).toLocaleString("pt-BR",{maximumFractionDigits:2})} créditos</strong></div>)}</div>}
    </section>
  </main></WorkspaceShell>;
}
