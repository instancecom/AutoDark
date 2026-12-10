import { createFileRoute } from "@tanstack/react-router";
import { removeMetaConnectionData, verifyMetaSignedRequest } from "@/lib/meta-privacy.server";

export const Route = createFileRoute("/api/public/meta/data-deletion")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const appSecret = process.env["META_APP_SECRET"];
        if (!appSecret) return Response.json({ error: "Deletion callback is not configured." }, { status: 503 });
        const form = await request.formData().catch(() => null);
        const signedRequest = form?.get("signed_request");
        if (typeof signedRequest !== "string" || signedRequest.length > 10000) {
          return Response.json({ error: "Invalid signed request." }, { status: 400 });
        }
        let payload: { user_id: string } | null = null;
        try { payload = await verifyMetaSignedRequest(signedRequest, appSecret); } catch { payload = null; }
        if (!payload) return Response.json({ error: "Invalid signed request." }, { status: 400 });
        const confirmationCode = crypto.randomUUID();
        const origin = new URL(request.url).origin;
        try {
          await removeMetaConnectionData(payload.user_id);
          return Response.json({
            url: `${origin}/data-deletion?code=${encodeURIComponent(confirmationCode)}`,
            confirmation_code: confirmationCode,
          });
        } catch {
          return Response.json({ error: "Unable to process deletion request." }, { status: 500 });
        }
      },
    },
  },
});
