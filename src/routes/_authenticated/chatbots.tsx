import { createFileRoute } from "@tanstack/react-router";
import { ChatbotsPage } from "@/components/chatbots-page";
import { loadWorkspace, pageHead } from "@/lib/workspace";

export const Route = createFileRoute("/_authenticated/chatbots")({
  validateSearch: (search: Record<string, unknown>) => ({
    channel: typeof search.channel === "string" ? search.channel : undefined,
  }),
  head: () => pageHead("Chatbot", "Crie chatbots de suporte com inteligência artificial."),
  loader: ({ context, location }) => loadWorkspace(context.queryClient, new URLSearchParams(location.searchStr).get("channel") || undefined),
  staleTime: 15_000,
  component: () => <ChatbotsPage data={Route.useLoaderData()} />,
});
