import { createFileRoute } from "@tanstack/react-router";
import { loadWorkspace, pageHead } from "@/lib/workspace";
import { MediaLibrary } from "@/components/media-library";
export const Route = createFileRoute("/_authenticated/videos")({
  validateSearch: (search: Record<string, unknown>) => ({ channel: typeof search["channel"] === "string" ? search["channel"] : undefined }),
  head: () => pageHead("Meus vídeos", "Importe e revise sua biblioteca privada de vídeos."),
  loader: ({ context, location }) => loadWorkspace(context.queryClient, new URLSearchParams(location.searchStr).get("channel") || undefined, "videos"),
  staleTime: 15_000,
  component: () => <MediaLibrary data={Route.useLoaderData()} kind="videos" />,
});
