import { useState, type FormEvent } from "react";
import { useRouter } from "@tanstack/react-router";
import { Save, LockKeyhole, Instagram, Trash2, CreditCard } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { beginInstagram } from "@/lib/instagram.functions";
import { disconnectInstagramAccount } from "@/lib/channel.functions";
import { beginCaktoCheckout, cancelCaktoSubscription } from "@/lib/billing.functions";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import type { WorkspaceData } from "@/lib/workspace";
import { WorkspaceShell, Accounts } from "./workspace-shell";
import { MuseConnectorSettings } from "./muse-connector-settings";
export function SettingsPage({ data, instagramResult = "" }: { data: WorkspaceData; instagramResult?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const begin = useServerFn(beginInstagram);
  const disconnect = useServerFn(disconnectInstagramAccount);
  const startCheckout = useServerFn(beginCaktoCheckout);
  const cancelCheckout = useServerFn(cancelCaktoSubscription);
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [cancelBusy, setCancelBusy] = useState(false);
  const billing = data.profile as (NonNullable<typeof data.profile> & { plan?: string; subscription_status?: string; subscription_ends_at?: string | null; cakto_subscription_id?: string | null }) | null;
  const paidActive = billing?.plan === "complete" && ["active", "trialing"].includes(billing.subscription_status ?? "");
  const connectedInstagramCount = data.accounts.filter((account) => account.platform === "instagram" && account.status === "connected").length;
  const instagramLimitReached = !data.isAdmin && !paidActive && connectedInstagramCount >= 1;
  const instagramAccounts = data.accounts.filter((a) => a.platform === "instagram");
  const connectedAccounts = instagramAccounts.filter((a) => a.status === "connected");
  const connected = connectedAccounts.length > 0;
  const messages: Record<string, string> = {
    connected: connected ? "Sua conta profissional está conectada." : "Atualize as contas para conferir a conexão.",
    cancelled: "A autorização foi cancelada. Você pode tentar novamente.",
    invalid_state: "A conexão expirou ou não pôde ser validada. Inicie novamente.",
    no_accounts: "Nenhuma conta profissional foi autorizada. Conecte novamente e selecione uma conta.",
    setup_required: "A conexão aguarda a configuração do aplicativo Meta.",
    failed: "Não foi possível concluir a conexão com o Instagram. Tente novamente.",
  };
  async function cancelSubscription() {
    if (!window.confirm("Deseja cancelar sua assinatura do AutoDark Completo? A Cakto processa o cancelamento e o acesso pago será atualizado após a confirmação.")) return;
    setCancelBusy(true);
    try {
      const result = await cancelCheckout();
      if (result.ok) {
        toast.success("Solicitação de cancelamento enviada à Cakto.");
        await router.invalidate();
      } else {
        toast.error(result.error ?? "Não foi possível cancelar a assinatura.");
      }
    } catch {
      toast.error("Não foi possível cancelar a assinatura. Tente novamente.");
    } finally { setCancelBusy(false); }
  }
  async function subscribe() {
    setCheckoutBusy(true);
    try {
      const result = await startCheckout();
      if (result.url) window.location.assign(result.url);
      else toast.error(result.error ?? "Não foi possível iniciar a contratação.");
    } catch {
      toast.error("Não foi possível iniciar a contratação. Tente novamente.");
    } finally { setCheckoutBusy(false); }
  }
  async function connectInstagram() {
    setConnecting(true);
    try {
      const result = await begin();
      if (result.url) window.location.assign(result.url);
      else toast.error(result.error ?? "Não foi possível iniciar a conexão.");
    } catch {
      toast.error("Não foi possível iniciar a conexão. Tente novamente.");
    } finally { setConnecting(false); }
  }
  async function disconnectInstagram(id: string) {
    if (!window.confirm("Desconectar esta conta? Seus vídeos, molduras, horários e histórico serão preservados e continuarão acessíveis neste canal.")) return;
    try {
      await disconnect({ data: { accountId: id } });
      toast.success("Conta desconectada. Os dados deste canal foram preservados.");
      await router.invalidate();
    } catch {
      toast.error("Não foi possível desconectar a conta.");
    }
  }
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    const f = new FormData(e.currentTarget);
    const { error } = await supabase
      .from("profiles")
      .update({ name: String(f.get("name")), timezone: String(f.get("timezone")) })
      .eq("id", data.userId);
    if (error) toast.error("Não foi possível salvar o perfil.");
    else {
      toast.success("Perfil atualizado.");
      await router.invalidate();
    }
    setBusy(false);
  }
  async function password(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    if (f.get("password") !== f.get("confirm")) {
      toast.error("As senhas não coincidem.");
      return;
    }
    setBusy(true);
    const { error } = await supabase.auth.updateUser({
      password: String(f.get("password")),
      current_password: String(f.get("current")),
    });
    if (error)
      toast.error(
        "Não foi possível alterar. Verifique sua senha atual e use uma nova senha segura.",
      );
    else {
      toast.success("Senha alterada.");
      form.reset();
    }
    setBusy(false);
  }
  return (
    <WorkspaceShell data={data}>
      <div className="page-heading">
        <div>
          <h1>
            Configurações<span className="text-primary">.</span>
          </h1>
          <p className="subtitle">Seu perfil e suas preferências de publicação.</p>
        </div>
      </div>
      <div className="settings-grid">
        <div>
          <h2 className="text-sm font-bold mb-6">Dados do perfil</h2>
          <form onSubmit={save}>
            <label className="field">
              Nome
              <input name="name" required minLength={2} defaultValue={data.profile?.name ?? ""} />
            </label>
            <label className="field">
              Fuso horário
              <select name="timezone" defaultValue={data.profile?.timezone ?? "America/Sao_Paulo"}>
                {[
                  "America/Sao_Paulo",
                  "America/Manaus",
                  "America/Recife",
                  "America/Fortaleza",
                  "America/Rio_Branco",
                  "Europe/Lisbon",
                  "UTC",
                ].map((z) => (
                  <option key={z} value={z}>
                    {z}
                  </option>
                ))}
              </select>
            </label>
            <Button disabled={busy} type="submit">
              <Save /> Salvar alterações
            </Button>
          </form>
          <h2 className="text-sm font-bold mt-10 mb-6">Segurança</h2>
          <form onSubmit={password}>
            <label className="field">
              Senha atual
              <input name="current" type="password" required autoComplete="current-password" />
            </label>
            <label className="field">
              Nova senha
              <input
                name="password"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
              />
            </label>
            <label className="field">
              Confirme a nova senha
              <input
                name="confirm"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
              />
            </label>
            <Button variant="outline" type="submit" disabled={busy}>
              <LockKeyhole /> Alterar senha
            </Button>
          </form>
        </div>
        <div>
          <section className="rounded-xl border border-border p-5 mb-8">
            <div className="flex items-center justify-between gap-3">
              <div>
                <span className="eyebrow">SUA ASSINATURA</span>
                <h2 className="text-lg font-bold mt-1">{data.isAdmin ? "Administrador" : paidActive ? "Plano Completo" : "Plano Free"}</h2>
                <p className="subtitle mt-1">{data.isAdmin ? "Acesso irrestrito a todos os recursos atuais e futuros da AutoDark." : paidActive ? "Acesso aos recursos completos da AutoDark." : "Experiência gratuita com limites de uso por recurso."}</p>
              </div>
              <CreditCard className="text-primary" size={22}/>
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-muted-foreground">{billing?.subscription_status === "active" ? "Assinatura ativa" : billing?.subscription_status === "past_due" ? "Pagamento pendente" : billing?.subscription_status === "canceled" ? "Assinatura cancelada" : "Sem cobrança recorrente"}</span>
              {data.isAdmin ? (
                <span className="text-xs font-semibold text-primary">Acesso total liberado</span>
              ) : !paidActive ? (
                <Button onClick={subscribe} disabled={checkoutBusy}>{checkoutBusy ? "Preparando…" : "Assinar Completo · R$ 29,90/mês"}</Button>
              ) : billing?.cakto_subscription_id ? (
                <Button variant="outline" onClick={cancelSubscription} disabled={cancelBusy}>{cancelBusy ? "Enviando…" : "Cancelar assinatura"}</Button>
              ) : null}
            </div>
          </section>
          <MuseConnectorSettings enabled={data.isAdmin || paidActive} />
          <h2 className="text-sm font-bold mb-6">Contas sociais</h2>
          <Accounts accounts={data.accounts} />
          <div className="mt-4 space-y-2">
            {instagramAccounts.map((account) => <div key={account.id} className="flex items-center justify-between gap-3 rounded-lg border border-border p-3">
              <div className="min-w-0"><strong className="block truncate">@{account.username ?? account.provider_account_id}</strong><span className="subtitle">{account.status === "connected" ? "Conectado" : "Desconectado · dados preservados"}</span></div>
              {account.status === "connected" && <Button variant="ghost" size="sm" onClick={() => disconnectInstagram(account.id)} aria-label={`Desconectar @${account.username ?? account.provider_account_id}`}><Trash2 /> Desconectar</Button>}
            </div>)}
          </div>
          {instagramLimitReached && <p className="subtitle mt-4">O plano Free permite conectar 1 conta Instagram. Faça upgrade para conectar até 5 contas.</p>}
          <Button className="mt-5" disabled={connecting || instagramLimitReached} onClick={connectInstagram}>
            <Instagram /> {connecting ? "Conectando…" : "Adicionar conta Instagram"}
          </Button>
          {messages[instagramResult] && <p className="subtitle mt-4" role="status">{messages[instagramResult]}</p>}
          <p className="subtitle mt-5">
            Você pode adicionar contas vinculadas a logins diferentes do Facebook/Meta. Cada canal mantém sua própria biblioteca, molduras, programação e publicações. A autorização é feita diretamente pela Meta; a AutoDark não solicita nem armazena sua senha. Consulte também a <a className="underline text-primary" href="/privacy">Política de Privacidade</a> e as <a className="underline text-primary" href="/data-deletion">instruções de exclusão de dados</a>.
          </p>
        </div>
      </div>
    </WorkspaceShell>
  );
}
