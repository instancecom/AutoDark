import { useState } from "react";
import { Copy, Link2, ShieldCheck, Unplug, Bot } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";

export function MuseConnectorSettings({ enabled }: { enabled: boolean }) {
  const [busy, setBusy] = useState(false);
  const [token, setToken] = useState("");
  const endpoint = (import.meta.env as Record<string, string | undefined>)["VITE_MUSE_CONNECTOR_URL"] || "";

  async function createToken() {
    setBusy(true);
    setToken("");
    try {
      const { data, error } = await (supabase as any).rpc("create_muse_connector_token");
      if (error) throw error;
      if (typeof data !== "string" || !data.startsWith("ad_muse_")) throw new Error("Resposta inválida.");
      setToken(data);
      toast.success("Credencial criada. Copie e guarde em local seguro.");
    } catch {
      toast.error("Não foi possível gerar a conexão. Confira seu plano e tente novamente.");
    } finally {
      setBusy(false);
    }
  }

  async function revokeToken() {
    if (!window.confirm("Desconectar o Muse? A credencial atual deixará de funcionar imediatamente.")) return;
    setBusy(true);
    try {
      const { error } = await (supabase as any).rpc("revoke_muse_connector_tokens");
      if (error) throw error;
      setToken("");
      toast.success("Acesso do Muse revogado.");
    } catch {
      toast.error("Não foi possível revogar a conexão.");
    } finally {
      setBusy(false);
    }
  }

  async function copy(value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(label);
    } catch {
      toast.error("Não foi possível copiar automaticamente.");
    }
  }

  return (
    <section className="rounded-xl border border-border p-5 mb-8">
      <div className="flex items-start gap-3">
        <div className="rounded-lg bg-primary/10 p-2 text-primary"><Bot size={22} /></div>
        <div className="min-w-0 flex-1">
          <span className="eyebrow">INTEGRAÇÃO EXCLUSIVA</span>
          <h2 className="text-lg font-bold mt-1">Meta Muse</h2>
          <p className="subtitle mt-1">Consulte seus resultados e gerencie recursos da AutoDark conversando com o Muse pelo WhatsApp.</p>
        </div>
      </div>
      {!enabled ? (
        <div className="mt-4 rounded-lg bg-muted/50 p-3">
          <p className="text-sm font-medium">Disponível no Plano Completo</p>
          <p className="subtitle mt-1">Conecte seu agente Muse à AutoDark sem contratar um adicional.</p>
        </div>
      ) : (
        <>
          <div className="mt-4 flex items-center gap-2 text-xs text-muted-foreground">
            <ShieldCheck size={15} /> Acesso individual, limitado à sua conta e revogável.
          </div>
          <div className="mt-4 rounded-lg border border-border p-3">
            <p className="text-sm font-semibold">Endereço do conector</p>
            {endpoint ? (
              <div className="mt-2 flex items-center gap-2">
                <code className="min-w-0 flex-1 break-all text-xs">{endpoint}</code>
                <Button type="button" size="sm" variant="outline" onClick={() => copy(endpoint, "Endereço copiado.")}><Copy size={14} /></Button>
              </div>
            ) : (
              <p className="subtitle mt-1">Será exibido quando o serviço de conexão estiver publicado.</p>
            )}
          </div>
          {token ? (
            <div className="mt-3 rounded-lg border border-primary/40 p-3">
              <p className="text-sm font-semibold">Sua credencial — exibida uma única vez</p>
              <code className="mt-2 block break-all text-xs">{token}</code>
              <Button className="mt-3" type="button" size="sm" onClick={() => copy(token, "Credencial copiada.")}><Copy size={14} /> Copiar credencial</Button>
              <p className="subtitle mt-2">Guarde-a em local seguro. Não envie em conversas nem compartilhe com outras pessoas.</p>
            </div>
          ) : null}
          <div className="mt-4 flex flex-wrap gap-2">
            <Button type="button" onClick={createToken} disabled={busy || !endpoint}>
              <Link2 size={16} /> {busy ? "Preparando…" : token ? "Gerar nova credencial" : "Gerar credencial"}
            </Button>
            <Button type="button" variant="outline" onClick={revokeToken} disabled={busy}>
              <Unplug size={16} /> Revogar acesso
            </Button>
          </div>
          <p className="subtitle mt-3">A conexão será liberada após a publicação do serviço e a validação do conector pela Meta. A credencial atual será substituída ao gerar uma nova.</p>
        </>
      )}
    </section>
  );
}
