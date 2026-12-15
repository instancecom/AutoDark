import { createFileRoute } from "@tanstack/react-router";
import { loadWorkspace, pageHead } from "@/lib/workspace";
import { MediaLibrary } from "@/components/media-library";
export const Route = createFileRoute("/_authenticated/frames")({
  validateSearch: (search: Record<string, unknown>) => ({ channel: typeof search["channel"] === "string" ? search["channel"] : undefined }),
  head: () => pageHead("Molduras", "Gerencie suas molduras transparentes e sua identidade visual."),
  loader: ({ context, location }) => loadWorkspace(context.queryClient, new URLSearchParams(location.searchStr).get("channel") || undefined, "frames"),
  staleTime: 15_000,
  component: () => <MediaLibrary data={Route.useLoaderData()} kind="frames" />,
});
