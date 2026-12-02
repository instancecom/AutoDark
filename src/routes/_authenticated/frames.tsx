import { createFileRoute } from "@tanstack/react-router";
import { getWorkspace, pageHead } from "@/lib/workspace";
import { MediaLibrary } from "@/components/media-library";
export const Route = createFileRoute("/_authenticated/frames")({
  head: () => pageHead("Molduras", "Gerencie suas molduras transparentes e sua identidade visual."),
  loader: () => getWorkspace(),
  component: () => <MediaLibrary data={Route.useLoaderData()} kind="frames" />,
});
