import { useState, type FormEvent } from "react";
import { useNavigate, Link } from "@tanstack/react-router";
import { ArrowRight, LockKeyhole } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { Brand } from "./workspace-shell";
export function AuthForm() {
  const [mode, setMode] = useState<"login" | "signup" | "forgot">("login");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const navigate = useNavigate();
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setMessage("");
    const form = new FormData(e.currentTarget);
    const email = String(form.get("email"));
    const password = String(form.get("password") ?? "");
    try {
      if (mode === "signup") {
        if (password !== form.get("confirm")) throw new Error("As senhas não coincidem.");
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: window.location.origin,
            data: { name: String(form.get("name")), terms_accepted: form.get("termsAccepted") === "on" },
          },
        });
        if (error) throw error;
        setMessage("Confira seu e-mail para confirmar o cadastro.");
      } else if (mode === "forgot") {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) throw error;
        setMessage(
          "Se o e-mail estiver cadastrado, você receberá um link para redefinir sua senha.",
        );
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error)
          throw new Error("E-mail ou senha inválidos. Verifique também a confirmação do e-mail.");
        await navigate({ to: "/dashboard" });
      }
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Não foi possível continuar.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="auth-screen">
      <Brand />
      <form className="auth-form" onSubmit={submit}>
        <div className="eyebrow mb-2">SEU WORKSPACE DE CONTEÚDO</div>
        <h1>
          {mode === "signup"
            ? "Crie sua conta"
            : mode === "forgot"
              ? "Recupere seu acesso"
              : "Bom ter você de volta"}
        </h1>
        <p className="subtitle">
          {mode === "signup"
            ? "Comece a organizar seus vídeos na AutoDark."
            : mode === "forgot"
              ? "Enviaremos um link seguro para seu e-mail."
              : "Entre para cuidar das suas próximas publicações."}
        </p>
        {mode === "signup" && (
          <label className="field">
            Nome
            <input name="name" required minLength={2} autoComplete="name" />
          </label>
        )}
        <label className="field">
          E-mail
          <input type="email" name="email" required autoComplete="email" />
        </label>
        {mode !== "forgot" && (
          <label className="field">
            Senha
            <input
              type="password"
              name="password"
              required
              minLength={8}
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
            />
          </label>
        )}
        {mode === "signup" && (
          <>
            <label className="field">
              Confirme sua senha
              <input
                type="password"
                name="confirm"
                required
                minLength={8}
                autoComplete="new-password"
              />
            </label>
            <label className="mb-5 flex gap-2 text-xs leading-5">
              <input type="checkbox" required name="termsAccepted" />
              Li e aceito os <Link to="/terms" target="_blank" className="underline">Termos de Uso</Link> e a <Link to="/privacy" target="_blank" className="underline">Política de Privacidade</Link> da AutoDark.
            </label>
          </>
        )}
        {mode === "login" && (
          <div className="flex justify-end mb-5">
            <Button
              type="button"
              variant="link"
              size="sm"
              onClick={() => {
                setMode("forgot");
                setMessage("");
              }}
            >
              Esqueci minha senha
            </Button>
          </div>
        )}
        {message && (
          <p role="status" className="text-xs bg-muted rounded-md p-3 mb-5 leading-6">
            {message}
          </p>
        )}
        <Button type="submit" disabled={busy} className="w-full" size="lg">
          {busy
            ? "Aguarde…"
            : mode === "signup"
              ? "Criar conta"
              : mode === "forgot"
                ? "Enviar link"
                : "Entrar na AutoDark"}
          <ArrowRight />
        </Button>
        <div className="mt-6 flex justify-center items-center gap-1 text-xs text-muted-foreground">
          {mode === "login" ? "Ainda não tem conta?" : "Já tem uma conta?"}
          <Button
            type="button"
            variant="link"
            size="sm"
            onClick={() => {
              setMode(mode === "login" ? "signup" : "login");
              setMessage("");
            }}
          >
            {mode === "login" ? "Criar conta" : "Entrar"}
          </Button>
        </div>
        <div className="mt-8 text-center text-[11px] text-muted-foreground flex gap-2 justify-center">
          <LockKeyhole size={13} /> Seus dados e arquivos são privados.
        </div>
      </form>
    </div>
  );
}
