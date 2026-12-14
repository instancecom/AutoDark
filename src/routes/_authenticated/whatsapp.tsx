import { createFileRoute } from "@tanstack/react-router";
import { WhatsAppPage } from "@/components/whatsapp-page";
import { loadWorkspace, pageHead } from "@/lib/workspace";

export const Route = createFileRoute("/_authenticated/whatsapp")({
  validateSearch: (search: Record<string, unknown>) => ({
    channel: typeof search.channel === "string" ? search.channel : undefined,
  }),
  head: () => pageHead("WhatsApp", "Gerencie contatos, mensagens e campanhas do WhatsApp."),
  loader: ({ context, location }) => loadWorkspace(context.queryClient, new URLSearchParams(location.searchStr).get("channel") || undefined),
  staleTime: 15_000,
  component: () => <WhatsAppPage data={Route.useLoaderData()} />,
});
