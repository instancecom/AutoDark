import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Brand } from "@/components/workspace-shell";
import { supabase } from "@/integrations/supabase/client";
import { pageHead } from "@/lib/workspace";
export const Route = createFileRoute("/reset-password")({
  head: () => ({ ...pageHead("Redefinir senha", "Recupere seu acesso à AutoDark com segurança."), meta: [...pageHead("Redefinir senha", "Recupere seu acesso à AutoDark com segurança.").meta, { name: "robots", content: "noindex, nofollow" }] }),
  component: Reset,
});
function Reset() {
  const [valid, setValid] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setValid(new URLSearchParams(window.location.hash.slice(1)).get("type") === "recovery");
  }, []);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    const f = new FormData(e.currentTarget);
    if (f.get("password") !== f.get("confirm")) {
      setMessage("As senhas não coincidem.");
      setBusy(false);
      return;
    }
    const { error } = await supabase.auth.updateUser({ password: String(f.get("password")) });
    setMessage(
      error
        ? "O link expirou ou a senha é inválida. Solicite um novo link."
        : "Senha atualizada. Você já pode entrar.",
    );
    setBusy(false);
  }
  return (
    <div className="auth-screen">
      <Brand />
      <form className="auth-form" onSubmit={submit}>
        <h1>Nova senha</h1>
        <p className="subtitle">
          {valid
            ? "Escolha uma senha segura para sua conta."
            : "Abra o link de recuperação enviado ao seu e-mail."}
        </p>
        {valid && (
          <>
            <label className="field">
              Senha
              <input name="password" type="password" minLength={8} required />
            </label>
            <label className="field">
              Confirme sua senha
              <input name="confirm" type="password" minLength={8} required />
            </label>
            <Button disabled={busy} type="submit" className="w-full">
              {busy ? "Salvando…" : "Salvar nova senha"}
            </Button>
          </>
        )}
        <p className="subtitle" role="status">
          {message}
        </p>
        <Button variant="link" asChild>
          <Link to="/auth">Voltar ao acesso</Link>
        </Button>
      </form>
    </div>
  );
}
