import { z } from "zod";
import {
  callbackSchema, encryptToken, GRAPH_BASE, hashState, loginUrl,
  readStateCookie, stateCookie, stateIsLive, stateSchema, validStateBinding,
  type MetaConfig,
} from "./instagram-oauth";

export function metaConfig(): MetaConfig | null {
  const appId = process.env["META_APP_ID"];
  const appSecret = process.env["META_APP_SECRET"];
  const configId = process.env["META_LOGIN_CONFIG_ID"];
  const redirectUri = process.env["META_REDIRECT_URI"];
  const encryptionKey = process.env["SOCIAL_TOKEN_ENCRYPTION_KEY"];
  if (!appId || !appSecret || !configId || !redirectUri || !encryptionKey) return null;
  if (!/^\d+$/.test(appId) || !/^\d+$/.test(configId)) return null;
  try {
    const url = new URL(redirectUri);
    if (url.protocol !== "https:" || url.pathname !== "/api/public/instagram/callback" || url.search || url.hash || url.username || url.password) return null;
  } catch { return null; }
  return { appId, appSecret, configId, redirectUri, encryptionKey };
}

function result(status: string) {
  return new Response(null, {
    status: 303,
    headers: {
      Location: `/settings?instagram=${status}`,
      "Set-Cookie": stateCookie("", true),
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
}

async function graph(path: string, token: string, params: Record<string, string>) {
  const url = new URL(`${GRAPH_BASE}/${path}`);
  url.search = new URLSearchParams(params).toString();
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error("Meta request failed");
  return response.json();
}

export async function startInstagram(request: Request) {
  const config = metaConfig();
  if (!config) return result("setup_required");
  const state = readStateCookie(request);
  if (!stateSchema.safeParse(state).success) return result("invalid_state");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin.from("oauth_states").select("expires_at")
    .eq("state_hash", await hashState(state)).eq("platform", "instagram").maybeSingle();
  if (error || !data || !stateIsLive(data.expires_at)) return result("invalid_state");
  return new Response(null, {
    status: 302,
    headers: { Location: loginUrl(config, state), "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" },
  });
}

export async function callbackInstagram(request: Request) {
  const params = new URL(request.url).searchParams;
  const parsed = callbackSchema.safeParse(Object.fromEntries(params));
  if (!parsed.success || !validStateBinding(parsed.data.state, readStateCookie(request))) return result("invalid_state");
  const config = metaConfig();
  if (!config) return result("setup_required");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  // DELETE ... RETURNING atomically consumes the state: parallel/replayed callbacks fail.
  const { data: state, error: stateError } = await supabaseAdmin.from("oauth_states")
    .delete().eq("state_hash", await hashState(parsed.data.state)).eq("platform", "instagram")
    .gt("expires_at", new Date().toISOString()).select("user_id").maybeSingle();
  if (stateError || !state) return result("invalid_state");
  if (parsed.data.error || parsed.data.error_reason) {
    return result(parsed.data.error === "access_denied" || parsed.data.error_reason === "user_denied" ? "cancelled" : "failed");
  }
  if (!parsed.data.code) return result("failed");
  try {
    // Official Unified Login exchange: credentials are sent only server-to-server.
    const exchangeUrl = new URL(`${GRAPH_BASE}/oauth/access_token`);
    exchangeUrl.search = new URLSearchParams({
      client_id: config.appId, client_secret: config.appSecret,
      redirect_uri: config.redirectUri, code: parsed.data.code,
    }).toString();
    const response = await fetch(exchangeUrl, { signal: AbortSignal.timeout(15000) });
    if (!response.ok) {
      // Log only the provider's error code, never URLs, bodies or tokens.
      const code = await response.json().then((b: { error?: { code?: unknown } }) => b.error?.code, () => undefined);
      console.error("instagram_callback_failed", { step: "token_exchange", status: response.status, code });
      return result("failed");
    }
    const token = z.object({ access_token: z.string().min(1), expires_in: z.number().positive().optional() }).parse(await response.json());
    const business = z.object({ id: z.string().regex(/^\\d+$/), client_business_id: z.string().regex(/^\\d+$/) }).parse(
      await graph("me", token.access_token, { fields: "id,client_business_id" }),
    );
    const accountSchema = z.object({ id: z.string().regex(/^\d+$/), username: z.string().max(100) });
    const accounts = [];
    let after: string | undefined;
    // Fetch only the documented endpoint, never arbitrary paging.next URLs.
    for (let page = 0; page < 20; page++) {
      const pageResult = z.object({
        data: z.array(accountSchema),
        paging: z.object({ next: z.string().optional(), cursors: z.object({ after: z.string().optional() }).optional() }).optional(),
      }).parse(await graph("me/assigned_instagram_accounts", token.access_token, {
        fields: "id,username", limit: "100", ...(after ? { after } : {}),
      }));
      accounts.push(...pageResult.data);
      if (!pageResult.paging?.next) break;
      after = pageResult.paging.cursors?.after;
      if (!after || page === 19) throw new Error("Invalid account pagination");
    }
    if (!accounts.length) return result("no_accounts");
    const connectionId = crypto.randomUUID();
    const { error } = await (supabaseAdmin as any).rpc("store_instagram_connection", {
      p_connection_id: connectionId,
      p_user_id: state.user_id,
      p_ciphertext: await encryptToken(token.access_token, config.encryptionKey, connectionId),
      p_business_id: business.client_business_id,
      p_meta_user_id: business.id,
      ...(token.expires_in ? { p_expires_at: new Date(Date.now() + token.expires_in * 1000).toISOString() } : {}),
      p_accounts: accounts,
    });
    if (error) {
      console.error("instagram_callback_failed", { step: "store_connection", code: error.code });
      return result("failed");
    }
    return result("connected");
  } catch (error) {
    // Provider responses may contain credentials. Log only the error kind, never URLs or bodies.
    console.error("instagram_callback_failed", { step: "account_lookup", kind: error instanceof z.ZodError ? "unexpected_response" : "request_failed" });
    return result("failed");
  }
}