import { createFileRoute } from "@tanstack/react-router";
import { Dashboard } from "@/components/workspace-shell";
import { getWorkspace, pageHead } from "@/lib/workspace";
export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => pageHead("Dashboard", "Acompanhe seus vídeos e próximas publicações na AutoDark."),
  loader: () => getWorkspace(),
  component: () => {
    const data = Route.useLoaderData();
    return <Dashboard data={data} />;
  },
});
