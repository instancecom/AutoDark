import { useEffect, useState, type FormEvent } from "react";
import { useNavigate, Link } from "@tanstack/react-router";
import { ArrowRight, LockKeyhole } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { Brand } from "./workspace-shell";
import { sendWelcomeEmailIfNeeded } from "@/lib/transactional-email.functions";

const GOOGLE_CONSENT_KEY = "autodark_google_terms_consent";

export function AuthForm() {
  const [mode, setMode] = useState<"login" | "signup" | "forgot">("login");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [googleTermsAccepted, setGoogleTermsAccepted] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    const isGoogleReturn = new URLSearchParams(window.location.search).get("oauth") === "google";
    if (!isGoogleReturn || window.localStorage.getItem(GOOGLE_CONSENT_KEY) !== "accepted") return;

    let active = true;
    async function finishGoogleSignIn() {
      setBusy(true);
      const { data, error: sessionError } = await supabase.auth.getSession();
      if (!active) return;
      if (sessionError || !data.session) {
        window.localStorage.removeItem(GOOGLE_CONSENT_KEY);
        setMessage("Não foi possível concluir o acesso com Google. Tente novamente.");
        setBusy(false);
        return;
      }

      const { error } = await supabase.auth.updateUser({
        data: {
          terms_accepted: true,
          terms_accepted_at: new Date().toISOString(),
        },
      });
      if (!active) return;
      window.localStorage.removeItem(GOOGLE_CONSENT_KEY);
      if (error) {
        setMessage("Sua sessão foi iniciada, mas não foi possível registrar o aceite dos termos. Entre novamente para concluir.");
        setBusy(false);
        return;
      }
      void sendWelcomeEmailIfNeeded().catch((error) => console.error("welcome_email_dispatch_failed", error));
      await navigate({ to: "/dashboard" });
    }

    void finishGoogleSignIn();
    return () => {
      active = false;
    };
  }, [navigate]);

  async function continueWithGoogle() {
    if (!googleTermsAccepted) {
      setMessage("Para continuar com Google, aceite os Termos de Uso e a Política de Privacidade.");
      return;
    }

    setBusy(true);
    setMessage("");
    window.localStorage.setItem(GOOGLE_CONSENT_KEY, "accepted");
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth?oauth=google` },
    });
    if (error) {
      window.localStorage.removeItem(GOOGLE_CONSENT_KEY);
      setMessage(error.message || "Não foi possível iniciar o acesso com Google.");
      setBusy(false);
    }
  }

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
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: window.location.origin,
            data: { name: String(form.get("name")), terms_accepted: form.get("termsAccepted") === "on" },
          },
        });
        if (error) throw error;
        if (data.session) void sendWelcomeEmailIfNeeded().catch((dispatchError) => console.error("welcome_email_dispatch_failed", dispatchError));
        setMessage(data.session ? "Conta criada com sucesso. Enviamos uma mensagem de boas-vindas." : "Confira seu e-mail para confirmar o cadastro.");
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
        void sendWelcomeEmailIfNeeded().catch((dispatchError) => console.error("welcome_email_dispatch_failed", dispatchError));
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

        {mode !== "forgot" && (
          <>
            <div className="relative my-5 flex items-center">
              <div className="flex-1 border-t border-border" />
              <span className="px-3 text-[11px] text-muted-foreground">ou continue com Google</span>
              <div className="flex-1 border-t border-border" />
            </div>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              className="w-full h-11"
              onClick={continueWithGoogle}
            >
              <svg aria-hidden="true" viewBox="0 0 48 48" className="h-[18px] w-[18px] shrink-0">
                <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z" transform="translate(0 4)" />
                <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.75 7.18l7.73 6C44.42 38.04 46.98 31.92 46.98 24.55Z" />
                <path fill="#FBBC05" d="M10.53 28.59A14.4 14.4 0 0 1 9.75 24c0-1.59.27-3.13.76-4.59l-7.98-6.19A23.9 23.9 0 0 0 0 24c0 3.87.93 7.53 2.56 10.78l7.97-6.19Z" transform="translate(1)" />
                <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.91-5.8l-7.73-6c-2.14 1.45-4.88 2.3-8.18 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z" />
              </svg>
              Continuar com Google
            </Button>
            <label className="mt-3 flex w-full items-start gap-2 text-xs leading-5 text-muted-foreground">
              <input
                type="checkbox"
                checked={googleTermsAccepted}
                onChange={(event) => setGoogleTermsAccepted(event.target.checked)}
                className="mt-1 h-4 w-4 shrink-0"
              />
              <span className="min-w-0 flex-1">
                Ao continuar com Google, confirmo que li e aceito os{" "}
                <Link to="/terms" target="_blank" className="underline">Termos de Uso</Link>
                {" "}e a{" "}
                <Link to="/privacy" target="_blank" className="underline">Política de Privacidade</Link>.
              </span>
            </label>
          </>
        )}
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
