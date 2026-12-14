import { createFileRoute } from "@tanstack/react-router";
import { AutomationsPage } from "@/components/automations-page";
import { loadWorkspace, pageHead } from "@/lib/workspace";

export const Route = createFileRoute("/_authenticated/automations")({
  validateSearch: (search: Record<string, unknown>) => ({
    channel: typeof search.channel === "string" ? search.channel : undefined,
  }),
  head: () => pageHead("Automações", "Crie funis e conecte as ferramentas da AutoDark."),
  loader: ({ context, location }) => loadWorkspace(context.queryClient, new URLSearchParams(location.searchStr).get("channel") || undefined),
  staleTime: 15_000,
  component: () => <AutomationsPage data={Route.useLoaderData()} />,
});
