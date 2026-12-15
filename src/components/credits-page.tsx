import { useCallback, useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, Coins, History, RefreshCw, Sparkles, TrendingDown, Zap } from "lucide-react";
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

export function CreditCostHint({feature,quantity=1}:{feature:string;quantity?:number}) {
  const [cost,setCost] = useState<{rate:number;unit:string}|null>(null);
  useEffect(()=>{let active=true;void supabase.rpc("get_my_api_credits" as any).then(({data,error})=>{if(!active||error||!data)return;const item=((data as CreditWallet).costs??[]).find(row=>row.feature===feature);if(item)setCost({rate:Number(item.credit_cost_per_unit),unit:item.unit});});return()=>{active=false;};},[feature]);
  if(!cost) return null;
  const amount=cost.rate*quantity;
  const label=cost.unit==="tokens"?(cost.rate*1000).toLocaleString("pt-BR",{maximumFractionDigits:2})+" créditos / 1.000 tokens":cost.unit==="seconds"?cost.rate.toLocaleString("pt-BR",{maximumFractionDigits:2})+" créditos / segundo":cost.rate.toLocaleString("pt-BR",{maximumFractionDigits:2})+" créditos / operação";
  return <span className="inline-flex items-center gap-1 text-xs text-muted-foreground"><Coins size={13}/>{cost.unit==="tokens"?label:amount.toLocaleString("pt-BR",{maximumFractionDigits:2})+" créditos"+(quantity>1?" · "+quantity+" unidades":"")}</span>;
}
export function CreditsSummary({userId}:{userId?:string}) {
  const {wallet,loading,error} = useCreditWallet(userId);
  const balance = Number(wallet?.balance??0);
  const allowance = Number(wallet?.allowance??0);
  const used = Number(wallet?.used??0);
  const percent = allowance>0?Math.min(100,used/allowance*100):0;
  return <section className="rounded-2xl border border-border bg-card p-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-2"><span className="rounded-xl bg-primary/10 p-2 text-primary"><Coins size={19}/></span><div><span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Carteira de IA</span><h2 className="font-semibold">Seus créditos</h2></div></div>
      <Button asChild variant="outline" size="sm"><Link to="/credits">Ver detalhes <TrendingDown size={15}/></Link></Button>
    </div>
    {loading?<p className="mt-5 text-sm text-muted-foreground">Carregando saldo…</p>:error?<p className="mt-5 text-sm text-muted-foreground">{error}</p>:<div className="mt-4 grid gap-4 sm:grid-cols-[1fr_1.2fr] sm:items-end">
      <div><strong className="text-3xl tracking-tight tabular-nums">{balance.toLocaleString("pt-BR",{maximumFractionDigits:0})}</strong><span className="ml-2 text-sm text-muted-foreground">créditos disponíveis</span><p className="mt-1 text-xs text-muted-foreground">{used.toLocaleString("pt-BR",{maximumFractionDigits:0})} de {allowance.toLocaleString("pt-BR")} utilizados neste mês</p></div>
      <div><div className="mb-2 flex justify-between text-xs text-muted-foreground"><span>Consumo mensal</span><span>{Math.round(percent)}%</span></div><div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary transition-all" style={{width:percent+"%"}}/></div><p className="mt-2 text-xs text-muted-foreground">Renovação mensal automática</p></div>
    </div>}
  </section>;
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
