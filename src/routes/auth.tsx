import { createFileRoute, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { AuthForm } from "@/components/auth-form";
import { pageHead } from "@/lib/workspace";
export const Route = createFileRoute("/auth")({
  beforeLoad: async ({ location }) => {
    // The Google OAuth callback must reach AuthForm to record the consent metadata.
    if (new URLSearchParams(location.searchStr).get("oauth") === "google") return;
    const { data } = await supabase.auth.getUser();
    if (data.user) throw redirect({ to: "/dashboard" });
  },
  head: () => ({ ...pageHead("Acesso", "Entre ou crie sua conta privada na AutoDark."), meta: [...pageHead("Acesso", "Entre ou crie sua conta privada na AutoDark.").meta, { name: "robots", content: "noindex, nofollow" }] }),
  component: AuthForm,
});
