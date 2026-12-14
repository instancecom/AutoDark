import { createFileRoute } from "@tanstack/react-router";
import { ReportsPage } from "@/components/reports-page";
import { loadWorkspace, pageHead } from "@/lib/workspace";
export const Route = createFileRoute("/_authenticated/reports")({
  validateSearch: (search: Record<string, unknown>) => ({ channel: typeof search["channel"] === "string" ? search["channel"] : undefined }),
  head: () => pageHead("Relatórios", "Acompanhe o desempenho das suas redes e campanhas na AutoDark."),
  loader: ({ context, location }) => loadWorkspace(context.queryClient, new URLSearchParams(location.searchStr).get("channel") || undefined),
  staleTime: 15_000,
  component: () => <ReportsPage data={Route.useLoaderData()} />,
});
