import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/instagram/callback")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { callbackInstagram } = await import("@/lib/instagram.server");
        return callbackInstagram(request);
      },
    },
  },
});