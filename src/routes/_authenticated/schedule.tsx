import { createFileRoute } from "@tanstack/react-router";
import { getWorkspace, pageHead } from "@/lib/workspace";
import { SchedulePage } from "@/components/schedule-page";
export const Route = createFileRoute("/_authenticated/schedule")({
  validateSearch: (search: Record<string, unknown>) => ({ channel: typeof search["channel"] === "string" ? search["channel"] : undefined }),
  head: () => pageHead("Agendamento", "Configure seus dias e horários semanais de publicação."),
  loader: ({ location }) => getWorkspace({ data: { channelId: new URLSearchParams(location.searchStr).get("channel") || undefined } }),
  staleTime: 15_000,
  component: () => <SchedulePage data={Route.useLoaderData()} />,
});
