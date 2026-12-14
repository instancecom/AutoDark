import { createFileRoute } from "@tanstack/react-router";
import { Dashboard } from "@/components/workspace-shell";
import { loadWorkspace, pageHead } from "@/lib/workspace";
export const Route = createFileRoute("/_authenticated/dashboard")({
  validateSearch: (search: Record<string, unknown>) => ({ channel: typeof search["channel"] === "string" ? search["channel"] : undefined }),
  head: () => pageHead("Dashboard", "Acompanhe seus vídeos e próximas publicações na AutoDark."),
  loader: ({ context, location }) => loadWorkspace(context.queryClient, new URLSearchParams(location.searchStr).get("channel") || undefined),
  staleTime: 15_000,
  component: () => {
    const data = Route.useLoaderData();
    return <Dashboard data={data} />;
  },
});
