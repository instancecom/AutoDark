function decodeBase64Url(value: string): Uint8Array {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=");
  return Uint8Array.from(atob(padded), (character) => character.charCodeAt(0));
}

export async function verifyMetaSignedRequest(signedRequest: string, appSecret: string) {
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
  if (payload.algorithm !== "HMAC-SHA256" || typeof payload.user_id !== "string" || !/^\\d+$/.test(payload.user_id)) return null;
  return payload as { user_id: string };
}

export async function removeMetaConnectionData(metaUserId: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const db = supabaseAdmin as any;
  const { data: connections, error } = await db.from("social_connections")
    .select("id,user_id").eq("meta_user_id", metaUserId);
  if (error) throw error;
  for (const connection of connections ?? []) {
    const { data: channels, error: channelLookupError } = await db.from("social_accounts")
      .select("id").eq("connection_id", connection.id);
    if (channelLookupError) throw channelLookupError;
    for (const channel of channels ?? []) {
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
    const { error: legacyTokenError } = await db.from("social_tokens")
      .delete().eq("user_id", connection.user_id).eq("platform", "instagram");
    if (legacyTokenError) throw legacyTokenError;
  }
}
