import { createFileRoute } from "@tanstack/react-router";
import { OrganizationPage } from "@/components/organization-page";
import { loadWorkspace, pageHead } from "@/lib/workspace";

export const Route = createFileRoute("/_authenticated/organization")({
  validateSearch: (search: Record<string, unknown>) => ({ channel: typeof search.channel === "string" ? search.channel : undefined }),
  head: () => pageHead("Central de organização", "Organize prévias, agendamentos, rascunhos e utilização do AutoDark."),
  loader: ({ context, location }) => loadWorkspace(context.queryClient, new URLSearchParams(location.searchStr).get("channel") || undefined),
  staleTime: 15_000,
  component: () => <OrganizationPage data={Route.useLoaderData()} />,
});
