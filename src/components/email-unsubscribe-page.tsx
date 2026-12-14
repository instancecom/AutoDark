import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { MailCheck, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { unsubscribeEmailContact } from "@/lib/email-campaigns.functions";

export function EmailUnsubscribePage({token}:{token:string}) {
  const unsubscribe=useServerFn(unsubscribeEmailContact);
  const [state,setState]=useState<"ready"|"done"|"error">("ready");
  const [busy,setBusy]=useState(false);
  async function confirm() {
    if(!token||busy)return;
    setBusy(true);
    const result=await unsubscribe({data:{token}});
    setState(result.ok?"done":"error");
    setBusy(false);
  }
  return <main className="min-h-screen flex items-center justify-center p-5">
    <section className="w-full max-w-md rounded-2xl border bg-card p-7 text-center space-y-4 shadow-sm">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-muted"><MailCheck size={24}/></div>
      {state==="done"?<><h1 className="text-xl font-semibold">Inscrição cancelada</h1><p className="text-sm text-muted-foreground">Este endereço não receberá novas campanhas deste remetente pelo AutoDark.</p></>:state==="error"?<><h1 className="text-xl font-semibold">Link indisponível</h1><p className="text-sm text-muted-foreground">Este link é inválido ou já foi utilizado. Se precisar, entre em contato com o remetente.</p></>:<><h1 className="text-xl font-semibold">Cancelar inscrição</h1><p className="text-sm text-muted-foreground">Confirme abaixo se deseja parar de receber campanhas deste remetente.</p><Button onClick={()=>void confirm()} disabled={!token||busy} className="w-full">{busy?"Processando…":"Confirmar descadastro"}</Button></>}
      <p className="flex items-center justify-center gap-1 text-xs text-muted-foreground"><ShieldCheck size={13}/> Solicitação processada com segurança pelo AutoDark.</p>
    </section>
  </main>;
}
