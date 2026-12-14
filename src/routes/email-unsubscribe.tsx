import { createFileRoute } from "@tanstack/react-router";
import { EmailUnsubscribePage } from "@/components/email-unsubscribe-page";
export const Route = createFileRoute("/email-unsubscribe")({
  validateSearch: (search: Record<string, unknown>) => ({ token: typeof search.token === "string" ? search.token : "" }),
  head: () => ({ meta: [{ title: "Cancelar inscrição · AutoDark" }, { name: "robots", content: "noindex, nofollow" }] }),
  component: () => <EmailUnsubscribePage token={Route.useSearch().token}/>,
});
