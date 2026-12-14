import { createFileRoute } from "@tanstack/react-router";
import { TelegramPage } from "@/components/telegram-page";
import { loadWorkspace, pageHead } from "@/lib/workspace";

export const Route = createFileRoute("/_authenticated/telegram")({
  validateSearch: (search: Record<string, unknown>) => ({
    channel: typeof search["channel"] === "string" ? search["channel"] : undefined,
  }),
  head: () => pageHead("Telegram", "Gerencie seus grupos, canais e publicações do Telegram."),
  loader: ({ context, location }) => loadWorkspace(context.queryClient, new URLSearchParams(location.searchStr).get("channel") || undefined),
  staleTime: 15_000,
  component: () => <TelegramPage data={Route.useLoaderData()} />,
});
