import { createFileRoute } from "@tanstack/react-router";
import { getWorkspace, pageHead } from "@/lib/workspace";
import { MediaLibrary } from "@/components/media-library";
export const Route = createFileRoute("/_authenticated/videos")({
  head: () => pageHead("Meus vídeos", "Importe e revise sua biblioteca privada de vídeos."),
  loader: () => getWorkspace(),
  component: () => <MediaLibrary data={Route.useLoaderData()} kind="videos" />,
});
