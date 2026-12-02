import { createFileRoute } from "@tanstack/react-router";
import { getWorkspace, pageHead } from "@/lib/workspace";
import { SchedulePage } from "@/components/schedule-page";
export const Route = createFileRoute("/_authenticated/schedule")({
  head: () => pageHead("Agendamento", "Configure seus dias e horários semanais de publicação."),
  loader: () => getWorkspace(),
  component: () => <SchedulePage data={Route.useLoaderData()} />,
});
