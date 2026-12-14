import { createFileRoute } from "@tanstack/react-router";
import { LinkShortenerPage } from "@/components/link-shortener-page";
import { loadWorkspace, pageHead } from "@/lib/workspace";

export const Route = createFileRoute("/_authenticated/links")({
  validateSearch: (search: Record<string, unknown>) => ({
    channel: typeof search.channel === "string" ? search.channel : undefined,
  }),
  head: () => pageHead("Encurtador de links", "Crie links curtos e acompanhe seus resultados."),
  loader: ({ context, location }) => loadWorkspace(context.queryClient, new URLSearchParams(location.searchStr).get("channel") || undefined),
  staleTime: 15_000,
  component: () => <LinkShortenerPage data={Route.useLoaderData()} />,
});
