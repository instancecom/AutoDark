import { z } from "zod";

export const OAUTH_TTL_SECONDS = 600;
export const STATE_COOKIE = "__Host-autodark_instagram_state";
export const GRAPH_BASE = "https://graph.facebook.com/v27.0";
export const stateSchema = z.string().regex(/^[a-f0-9]{64}$/);
export const callbackSchema = z.object({
  state: stateSchema,
  code: z.string().min(1).max(4096).optional(),
  error: z.string().max(200).optional(),
  error_reason: z.string().max(200).optional(),
});

export type MetaConfig = {
  appId: string;
  appSecret: string;
  configId: string;
  redirectUri: string;
  encryptionKey: string;
};

export function loginUrl(config: Pick<MetaConfig, "appId" | "configId" | "redirectUri">, state: string) {
  stateSchema.parse(state);
  const url = new URL("https://www.facebook.com/dialog/oauth");
  url.search = new URLSearchParams({
    client_id: config.appId,
    config_id: config.configId,
    redirect_uri: config.redirectUri,
    response_type: "code",
    prompt: "login",
    state,
  }).toString();
  return url.toString();
}

export function randomState() {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), (v) => v.toString(16).padStart(2, "0")).join("");
}

export async function hashState(state: string) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(state));
  return Array.from(new Uint8Array(hash), (v) => v.toString(16).padStart(2, "0")).join("");
}

export function stateCookie(state: string, clear = false) {
  return `${STATE_COOKIE}=${clear ? "" : state}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${clear ? 0 : OAUTH_TTL_SECONDS}`;
}

export function readStateCookie(request: Request) {
  const cookie = request.headers.get("cookie")?.split(";").map((v) => v.trim()).find((v) => v.startsWith(`${STATE_COOKIE}=`));
  return cookie?.slice(STATE_COOKIE.length + 1) ?? "";
}

export function validStateBinding(queryState: string, cookieState: string) {
  if (!stateSchema.safeParse(queryState).success || !stateSchema.safeParse(cookieState).success) return false;
  let difference = 0;
  for (let i = 0; i < 64; i++) difference |= queryState.charCodeAt(i) ^ cookieState.charCodeAt(i);
  return difference === 0;
}

export function stateIsLive(expiresAt: string, now = Date.now()) {
  return new Date(expiresAt).getTime() > now;
}

function base64(bytes: Uint8Array) {
  return btoa(Array.from(bytes, (v) => String.fromCharCode(v)).join(""));
}

async function aesKey(secret: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret));
  return crypto.subtle.importKey("raw", digest, "AES-GCM", false, ["encrypt", "decrypt"]);
}

export async function encryptToken(token: string, secret: string, userId: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: new TextEncoder().encode(`${userId}:instagram`) },
    await aesKey(secret),
    new TextEncoder().encode(token),
  );
  return `v1.${base64(iv)}.${base64(new Uint8Array(encrypted))}`;
}

// Server-only consumers: never return decrypted credentials through RPC or HTTP.
export async function decryptToken(ciphertext: string, secret: string, userId: string) {
  const [version, iv, data] = ciphertext.split(".");
  if (version !== "v1" || !iv || !data) throw new Error("Invalid encrypted credential");
  const decode = (value: string) => Uint8Array.from(atob(value), (v) => v.charCodeAt(0));
  const decrypted = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: decode(iv), additionalData: new TextEncoder().encode(`${userId}:instagram`) },
    await aesKey(secret),
    decode(data),
  );
  return new TextDecoder().decode(decrypted);
}