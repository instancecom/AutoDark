import { createFileRoute } from "@tanstack/react-router";
import { BioPagePublic } from "@/components/bio-page-public";

export const Route = createFileRoute("/p/$slug")({
  head: () => ({ meta: [{ title: "Link na Bio" }] }),
  component: () => <BioPagePublic slug={Route.useParams().slug} />,
});
