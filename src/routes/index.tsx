import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { LandingPage } from "@/components/landing-page";
import { pageHead } from "@/lib/workspace";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/")({
  head: () => ({
    links: [{ rel: "canonical", href: "https://autodarkia.lovable.app/" }],
    ...pageHead(
      "Plataforma de Gestão de Conteúdo para Instagram, Telegram e E-mail",
      "Gerencie conteúdos, contas do Instagram, grupos do Telegram e campanhas de e-mail em uma plataforma. Organize vídeos, crie modelos, planeje publicações e acompanhe sua operação com a AutoDark.",
    ),
    meta: [
      ...pageHead(
        "Plataforma de Gestão de Conteúdo para Instagram, Telegram e E-mail",
        "Gerencie conteúdos, contas do Instagram, grupos do Telegram e campanhas de e-mail em uma plataforma. Organize vídeos, crie modelos, planeje publicações e acompanhe sua operação com a AutoDark.",
      ).meta,
      { property: "og:site_name", content: "AutoDark" },
      { property: "og:locale", content: "pt_BR" },
      { property: "og:url", content: "https://autodarkia.lovable.app/" },
      { property: "og:image", content: "https://autodarkia.lovable.app/og-image.png" },
      { property: "og:image:width", content: "1672" },
      { property: "og:image:height", content: "941" },
      { property: "og:image:alt", content: "AutoDark — Crie. Agende. Publique. Automaticamente." },
      { name: "twitter:title", content: "AutoDark | Gestão de Conteúdo, Redes Sociais e E-mail" },
      { name: "twitter:description", content: "Organize conteúdos, gerencie canais e planeje publicações e campanhas em um só lugar." },
      { name: "twitter:image", content: "https://autodarkia.lovable.app/og-image.png" },
    ],
  }),
  component: Index,
});

function Index() {
  const navigate = useNavigate();
  const [checkingSession, setCheckingSession] = useState(true);

  useEffect(() => {
    let active = true;

    // Read the persisted session first. Protected routes still validate the user
    // with getUser(), but the public landing page must not flash for signed-in users.
    supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;

      if (!error && data.session) {
        navigate({ to: "/dashboard", replace: true });
        return;
      }

      setCheckingSession(false);
    }).catch(() => {
      if (active) setCheckingSession(false);
    });

    return () => {
      active = false;
    };
  }, [navigate]);

  if (checkingSession) {
    return (
      <main className="grid min-h-screen place-items-center bg-background" aria-label="Verificando acesso">
        <div className="flex flex-col items-center gap-3 text-muted-foreground">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-current border-t-transparent" />
          <span className="text-sm">Verificando seu acesso...</span>
        </div>
      </main>
    );
  }

  return <LandingPage />;
}
