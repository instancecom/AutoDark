import { useState, type FormEvent } from "react";
import { useRouter } from "@tanstack/react-router";
import { Save, LockKeyhole } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import type { WorkspaceData } from "@/lib/workspace";
import { WorkspaceShell, Accounts } from "./workspace-shell";
export function SettingsPage({ data }: { data: WorkspaceData }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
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
          <h2 className="text-sm font-bold mb-6">Contas sociais</h2>
          <Accounts />
          <p className="subtitle mt-5">
            Nenhuma conta conectada. A configuração dos aplicativos oficiais é necessária antes da
            autorização e publicação.
          </p>
        </div>
      </div>
    </WorkspaceShell>
  );
}
