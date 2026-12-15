import { createFileRoute } from "@tanstack/react-router";
import { CreditsPage } from "@/components/credits-page";
import { loadWorkspace, pageHead } from "@/lib/workspace";
export const Route = createFileRoute("/_authenticated/credits")({
  head: () => pageHead("Seus créditos", "Acompanhe seu saldo e consumo de créditos de IA."),
  loader: ({ context }) => loadWorkspace(context.queryClient),
  staleTime: 15_000,
  component: () => <CreditsPage data={Route.useLoaderData()} />,
});
