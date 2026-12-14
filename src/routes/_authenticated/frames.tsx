import { createFileRoute } from "@tanstack/react-router";
import { getWorkspace, pageHead } from "@/lib/workspace";
import { MediaLibrary } from "@/components/media-library";
export const Route = createFileRoute("/_authenticated/frames")({
  validateSearch: (search: Record<string, unknown>) => ({ channel: typeof search["channel"] === "string" ? search["channel"] : undefined }),
  head: () => pageHead("Molduras", "Gerencie suas molduras transparentes e sua identidade visual."),
  loader: ({ location }) => getWorkspace({ data: { channelId: new URLSearchParams(location.searchStr).get("channel") || undefined } }),
  staleTime: 15_000,
  component: () => <MediaLibrary data={Route.useLoaderData()} kind="frames" />,
});
