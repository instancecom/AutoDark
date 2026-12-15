import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Coins, TrendingDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";

type WalletData = { plan:string; allowance:number; balance:number; used:number; costs?:Array<{provider:string;feature:string;unit:string;credit_cost_per_unit:number}> };

export function CreditCostHint({feature,quantity=1}:{feature:string;quantity?:number}) {
  const [cost,setCost] = useState<{rate:number;unit:string}|null>(null);
  useEffect(()=>{let active=true;void supabase.rpc("get_my_api_credits" as any).then(({data,error})=>{if(!active||error||!data)return;const item=((data as WalletData).costs??[]).find(row=>row.feature===feature);if(item)setCost({rate:Number(item.credit_cost_per_unit),unit:item.unit});});return()=>{active=false;};},[feature]);
  if(!cost) return null;
  const amount=cost.rate*quantity;
  const label=cost.unit==="tokens"?(cost.rate*1000).toLocaleString("pt-BR",{maximumFractionDigits:2})+" créditos / 1.000 tokens":cost.unit==="seconds"?cost.rate.toLocaleString("pt-BR",{maximumFractionDigits:2})+" créditos / segundo":cost.rate.toLocaleString("pt-BR",{maximumFractionDigits:2})+" créditos / operação";
  return <span className="inline-flex items-center gap-1 text-xs text-muted-foreground"><Coins size={13}/>{cost.unit==="tokens"?label:amount.toLocaleString("pt-BR",{maximumFractionDigits:2})+" créditos"+(quantity>1?" · "+quantity+" unidades":"")}</span>;
}

export function CreditsSummary({userId}:{userId?:string}) {
  const [wallet,setWallet] = useState<WalletData|null>(null);
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState("");
  useEffect(()=>{let active=true;if(!userId)return;void supabase.rpc("get_my_api_credits" as any).then(({data,error:rpcError})=>{if(!active)return;if(rpcError)setError("Não foi possível carregar seus créditos.");else setWallet(data as WalletData);setLoading(false);});return()=>{active=false;};},[userId]);
  const balance=Number(wallet?.balance??0), allowance=Number(wallet?.allowance??0), used=Number(wallet?.used??0);
  const percent=allowance>0?Math.min(100,used/allowance*100):0;
  return <section className="rounded-2xl border border-border bg-card p-5">
    <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-2"><span className="rounded-xl bg-primary/10 p-2 text-primary"><Coins size={19}/></span><div><span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Carteira de IA</span><h2 className="font-semibold">Seus créditos</h2></div></div><Button asChild variant="outline" size="sm"><Link to="/credits">Ver detalhes <TrendingDown size={15}/></Link></Button></div>
    {loading?<p className="mt-5 text-sm text-muted-foreground">Carregando saldo…</p>:error?<p className="mt-5 text-sm text-muted-foreground">{error}</p>:<div className="mt-4 grid gap-4 sm:grid-cols-[1fr_1.2fr] sm:items-end"><div><strong className="text-3xl tracking-tight tabular-nums">{balance.toLocaleString("pt-BR",{maximumFractionDigits:0})}</strong><span className="ml-2 text-sm text-muted-foreground">créditos disponíveis</span><p className="mt-1 text-xs text-muted-foreground">{used.toLocaleString("pt-BR",{maximumFractionDigits:0})} de {allowance.toLocaleString("pt-BR")} utilizados neste mês</p></div><div><div className="mb-2 flex justify-between text-xs text-muted-foreground"><span>Consumo mensal</span><span>{Math.round(percent)}%</span></div><div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary transition-all" style={{width:percent+"%"}}/></div><p className="mt-2 text-xs text-muted-foreground">Renovação mensal automática</p></div></div>}
  </section>;
}
