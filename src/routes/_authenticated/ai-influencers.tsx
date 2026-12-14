import { createFileRoute } from "@tanstack/react-router";
import { AIInfluencersPage } from "@/components/ai-influencers-page";
import { loadWorkspace, pageHead } from "@/lib/workspace";

export const Route = createFileRoute("/_authenticated/ai-influencers")({
  validateSearch: (search: Record<string, unknown>) => ({
    channel: typeof search.channel === "string" ? search.channel : undefined,
  }),
  head: () => pageHead("Influenciadores IA", "Crie personagens virtuais e vídeos de divulgação com inteligência artificial."),
  loader: ({ context, location }) => loadWorkspace(context.queryClient, new URLSearchParams(location.searchStr).get("channel") || undefined),
  staleTime: 15_000,
  component: () => <AIInfluencersPage data={Route.useLoaderData()} />,
});
