import { createFileRoute } from "@tanstack/react-router";
import { getWorkspace, pageHead } from "@/lib/workspace";
import { SettingsPage } from "@/components/settings-page";
export const Route = createFileRoute("/_authenticated/settings")({
  validateSearch: (search: Record<string, unknown>) => ({
    instagram: typeof search["instagram"] === "string" ? search["instagram"] : "",
  }),
  head: () =>
    pageHead("Configurações", "Gerencie seu perfil, segurança e contas sociais na AutoDark."),
  loader: () => getWorkspace(),
  component: () => <SettingsPage data={Route.useLoaderData()} instagramResult={Route.useSearch().instagram} />,
});
