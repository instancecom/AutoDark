import { createFileRoute } from "@tanstack/react-router";
import { EmailCampaignsPage } from "@/components/email-campaigns-page";
import { loadWorkspace, pageHead } from "@/lib/workspace";
export const Route = createFileRoute("/_authenticated/email-campaigns")({
  validateSearch: (search: Record<string, unknown>) => ({ channel: typeof search.channel === "string" ? search.channel : undefined }),
  head: () => pageHead("Campanhas de e-mail", "Gerencie seus contatos, listas e campanhas de e-mail."),
  loader: ({ context, location }) => loadWorkspace(context.queryClient, new URLSearchParams(location.searchStr).get("channel") || undefined),
  staleTime: 15_000,
  component: () => <EmailCampaignsPage data={Route.useLoaderData()} />,
});
