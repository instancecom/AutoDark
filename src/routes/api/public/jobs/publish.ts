import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";
import { runPublisher } from "@/lib/publisher.server";

export const Route = createFileRoute("/api/public/jobs/publish")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authFailure = await authenticateCronRequest(request);
        if (authFailure) return authFailure;
        return Response.json(await runPublisher());
      },
    },
  },
});
