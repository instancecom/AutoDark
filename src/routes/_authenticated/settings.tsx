import { createFileRoute } from "@tanstack/react-router";
import { loadWorkspace, pageHead } from "@/lib/workspace";
import { SettingsPage } from "@/components/settings-page";
export const Route = createFileRoute("/_authenticated/settings")({
  validateSearch: (search: Record<string, unknown>) => ({
    instagram: typeof search["instagram"] === "string" ? search["instagram"] : "",
    channel: typeof search["channel"] === "string" ? search["channel"] : undefined,
  }),
  head: () =>
    pageHead("Configurações", "Gerencie seu perfil, segurança e contas sociais na AutoDark."),
  loader: ({ context, location }) => loadWorkspace(context.queryClient, new URLSearchParams(location.searchStr).get("channel") || undefined),
  staleTime: 15_000,
  component: () => <SettingsPage data={Route.useLoaderData()} instagramResult={Route.useSearch().instagram} />,
});
