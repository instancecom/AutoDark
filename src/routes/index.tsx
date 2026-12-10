import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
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

  useEffect(() => {
    let active = true;
    supabase.auth.getUser().then(({ data }) => {
      if (active && data.user) navigate({ to: "/dashboard", replace: true });
    });
    return () => {
      active = false;
    };
  }, [navigate]);

  return <LandingPage />;
}
