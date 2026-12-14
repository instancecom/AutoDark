import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { LandingPage } from "@/components/landing-page";
import { pageHead } from "@/lib/workspace";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/")({
  head: () => ({
    ...pageHead(
      "Organize sua rotina de conteúdo",
      "Organize vídeos, modelos visuais e programação de publicações em um só lugar com a AutoDark.",
    ),
    meta: [
      ...pageHead(
        "Organize sua rotina de conteúdo",
        "Organize vídeos, modelos visuais e programação de publicações em um só lugar com a AutoDark.",
      ).meta,
      { property: "og:image", content: "https://autodarkia.lovable.app/og-image.png" },
      { property: "og:image:width", content: "1672" },
      { property: "og:image:height", content: "941" },
      { property: "og:image:alt", content: "AutoDark — Crie. Agende. Publique. Automaticamente." },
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
