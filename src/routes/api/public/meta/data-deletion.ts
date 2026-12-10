import { createFileRoute } from "@tanstack/react-router";

function decodeBase64Url(value: string): Uint8Array {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=");
  return Uint8Array.from(atob(padded), (character) => character.charCodeAt(0));
}

async function verifySignedRequest(signedRequest: string, appSecret: string) {
  const [encodedSignature, encodedPayload] = signedRequest.split(".");
  if (!encodedSignature || !encodedPayload) return null;
  const signature = decodeBase64Url(encodedSignature);
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(appSecret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const expected = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(encodedPayload)));
  if (signature.length !== expected.length) return null;
  let difference = 0;
  for (let i = 0; i < signature.length; i++) difference |= signature[i] ^ expected[i];
  if (difference !== 0) return null;
  const payload = JSON.parse(new TextDecoder().decode(decodeBase64Url(encodedPayload)));
  if (payload.algorithm !== "HMAC-SHA256" || typeof payload.user_id !== "string" || !/^\d+$/.test(payload.user_id)) return null;
  return payload as { user_id: string };
}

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
        try { payload = await verifySignedRequest(signedRequest, appSecret); } catch { payload = null; }
        if (!payload) return Response.json({ error: "Invalid signed request." }, { status: 400 });

        const confirmationCode = crypto.randomUUID();
        const origin = new URL(request.url).origin;
        try {
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const db = supabaseAdmin as any;
          const { data: connections, error } = await db.from("social_connections")
            .select("id,user_id").eq("meta_user_id", payload.user_id);
          if (error) throw error;
          for (const connection of connections ?? []) {
            const { data: channels, error: channelLookupError } = await db.from("social_accounts")
              .select("id").eq("connection_id", connection.id);
            if (channelLookupError) throw channelLookupError;
            for (const channel of channels ?? []) {
              // Remove Meta-issued publication identifiers while preserving user-created media.
              const { error: publicationError } = await db.from("publications")
                .update({ channel_id: null, provider_id: null, metadata: {} })
                .eq("channel_id", channel.id);
              if (publicationError) throw publicationError;
            }
            const { error: deleteError } = await db.from("social_accounts")
              .delete().eq("connection_id", connection.id);
            if (deleteError) throw deleteError;
            const { error: connectionError } = await db.from("social_connections")
              .delete().eq("id", connection.id);
            if (connectionError) throw connectionError;
            // Remove the legacy encrypted copy created before multi-channel support.
            const { error: legacyTokenError } = await db.from("social_tokens")
              .delete().eq("user_id", connection.user_id).eq("platform", "instagram");
            if (legacyTokenError) throw legacyTokenError;
          }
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
