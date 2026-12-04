// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { callbackInstagram } from "../lib/instagram.server";
import { STATE_COOKIE } from "../lib/instagram-oauth";

const mocks = vi.hoisted(() => ({ consume: vi.fn(), rpc: vi.fn() }));
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    from: () => ({ delete: () => ({ eq: () => ({ eq: () => ({ gt: () => ({ select: () => ({ maybeSingle: mocks.consume }) }) }) }) }) }),
    rpc: mocks.rpc,
  },
}));

const state = "a".repeat(64);
function callback(query: string, cookie = state) {
  return new Request(`https://app.example/api/public/instagram/callback?state=${state}&${query}`, {
    headers: { cookie: `${STATE_COOKIE}=${cookie}` },
  });
}

describe("Instagram callback", () => {
  beforeEach(() => {
    vi.stubEnv("META_APP_ID", "123");
    vi.stubEnv("META_APP_SECRET", "test-only-secret");
    vi.stubEnv("META_LOGIN_CONFIG_ID", "456");
    vi.stubEnv("META_REDIRECT_URI", "https://app.example/api/public/instagram/callback");
    vi.stubEnv("SOCIAL_TOKEN_ENCRYPTION_KEY", "test-only-encryption-key");
    mocks.consume.mockResolvedValue({ data: { user_id: "owner-a" }, error: null });
    mocks.rpc.mockResolvedValue({ error: null });
  });
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.clearAllMocks(); });

  it("rejects another browser without accessing credentials", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const response = await callbackInstagram(callback("code=test-code", "b".repeat(64)));
    expect(response.headers.get("location")).toBe("/settings?instagram=invalid_state");
    expect(mocks.consume).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("rejects consumed or expired state before token exchange", async () => {
    mocks.consume.mockResolvedValue({ data: null, error: null });
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const response = await callbackInstagram(callback("code=test-code"));
    expect(response.headers.get("location")).toBe("/settings?instagram=invalid_state");
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("consumes state on cancellation and never exchanges a token", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const response = await callbackInstagram(callback("error=access_denied"));
    expect(response.headers.get("location")).toBe("/settings?instagram=cancelled");
    expect(mocks.consume).toHaveBeenCalledOnce();
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("never saves a connection when Meta rejects the code", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 400 })));
    const response = await callbackInstagram(callback("code=test-code"));
    expect(response.headers.get("location")).toBe("/settings?instagram=failed");
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
  it("stores only encrypted credentials scoped to the state owner after official account confirmation", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(Response.json({ access_token: "test-only-token" }))
      .mockResolvedValueOnce(Response.json({ client_business_id: "999" }))
      .mockResolvedValueOnce(Response.json({ data: [{ id: "789", username: "test_account" }] }));
    vi.stubGlobal("fetch", fetchMock);
    const response = await callbackInstagram(callback("code=test-code"));
    expect(response.headers.get("location")).toBe("/settings?instagram=connected");
    const exchange = new URL(String(fetchMock.mock.calls[0]?.[0]));
    expect(exchange.searchParams.get("redirect_uri")).toBe("https://app.example/api/public/instagram/callback");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(mocks.rpc).toHaveBeenCalledWith("store_instagram_connection", expect.objectContaining({
      p_user_id: "owner-a", p_business_id: "999", p_accounts: [{ id: "789", username: "test_account" }],
    }));
    const saved = mocks.rpc.mock.calls[0]?.[1] as { p_ciphertext: string; p_expires_at?: string } | undefined;
    expect(saved?.p_ciphertext).toMatch(/^v1\./);
    expect(saved?.p_ciphertext).not.toContain("test-only-token");
    expect(saved?.p_expires_at).toBeUndefined();
    expect(response.headers.get("location")).not.toContain("test-only-token");
  });
});