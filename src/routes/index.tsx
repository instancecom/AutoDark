import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Dashboard } from "@/components/workspace-shell";
import { pageHead } from "@/lib/workspace";
import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";

// The home route ships no og:image, so serve-time hosting can inject the
// project's social preview (explicit og:image or latest screenshot).
export const Route = createFileRoute("/")({
  head: () =>
    pageHead(
      "Visão geral",
      "AutoDark — organize vídeos, molduras e sua programação de publicações.",
    ),
  component: Index,
});

// IMPORTANT: Replace this placeholder. See ./README.md for routing conventions.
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
  return <Dashboard />;
}
