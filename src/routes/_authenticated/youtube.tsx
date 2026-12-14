import { createFileRoute } from "@tanstack/react-router";
import { YouTubePage } from "@/components/youtube-page";
import { loadWorkspace, pageHead } from "@/lib/workspace";

export const Route = createFileRoute("/_authenticated/youtube")({
  validateSearch: (search: Record<string, unknown>) => ({
    channel: typeof search["channel"] === "string" ? search["channel"] : undefined,
  }),
  head: () => pageHead("YouTube", "Prepare e organize publicações de Shorts e vídeos para o YouTube."),
  loader: ({ context, location }) => loadWorkspace(context.queryClient, new URLSearchParams(location.searchStr).get("channel") || undefined),
  staleTime: 15_000,
  component: () => <YouTubePage data={Route.useLoaderData()} />,
});
