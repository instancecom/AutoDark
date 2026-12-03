import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/instagram/start")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { startInstagram } = await import("@/lib/instagram.server");
        return startInstagram(request);
      },
    },
  },
});