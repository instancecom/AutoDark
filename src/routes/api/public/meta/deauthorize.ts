import { createFileRoute } from "@tanstack/react-router";
import { removeMetaConnectionData, verifyMetaSignedRequest } from "@/lib/meta-privacy.server";

export const Route = createFileRoute("/api/public/meta/deauthorize")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const appSecret = process.env["META_APP_SECRET"];
        if (!appSecret) return Response.json({ error: "Deauthorization callback is not configured." }, { status: 503 });
        const form = await request.formData().catch(() => null);
        const signedRequest = form?.get("signed_request");
        if (typeof signedRequest !== "string" || signedRequest.length > 10000) {
          return Response.json({ error: "Invalid signed request." }, { status: 400 });
        }
        try {
          const payload = await verifyMetaSignedRequest(signedRequest, appSecret);
          if (!payload) return Response.json({ error: "Invalid signed request." }, { status: 400 });
          await removeMetaConnectionData(payload.user_id);
          return new Response(null, { status: 200, headers: { "Cache-Control": "no-store" } });
        } catch {
          return Response.json({ error: "Unable to process deauthorization." }, { status: 500 });
        }
      },
    },
  },
});
