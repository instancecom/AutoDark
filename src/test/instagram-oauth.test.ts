// @vitest-environment node
import { describe, expect, it } from "vitest";
import { decryptToken, encryptToken, hashState, loginUrl, OAUTH_TTL_SECONDS, randomState, readStateCookie, stateCookie, stateIsLive, validStateBinding } from "../lib/instagram-oauth";

describe("Instagram OAuth security", () => {
  it("uses Unified Login configuration and code, without credentials in the browser URL", () => {
    const url = new URL(loginUrl({ appId: "123", configId: "456", redirectUri: "https://app.example/api/public/instagram/callback" }, "a".repeat(64)));
    expect(url.origin).toBe("https://www.facebook.com");
    expect(url.searchParams.get("config_id")).toBe("456");
    expect(url.searchParams.get("response_type")).toBe("code");
    expect(url.searchParams.has("client_secret")).toBe(false);
    expect(url.searchParams.has("access_token")).toBe(false);
  });
  it("rejects missing, malformed or another browser's state", () => {
    expect(validStateBinding("a".repeat(64), "a".repeat(64))).toBe(true);
    expect(validStateBinding("a".repeat(64), "b".repeat(64))).toBe(false);
    expect(validStateBinding("a".repeat(64), "")).toBe(false);
    expect(validStateBinding("bad", "bad")).toBe(false);
  });
  it("expires state after ten minutes and rejects expired dates", () => {
    expect(OAUTH_TTL_SECONDS).toBe(600);
    expect(stateIsLive("2026-12-02T10:10:00Z", Date.parse("2026-12-02T10:10:00Z"))).toBe(false);
    expect(stateIsLive("2026-12-02T10:10:00Z", Date.parse("2026-12-02T10:09:59Z"))).toBe(true);
  });
  it("binds the state to a secure HttpOnly cookie", () => {
    const cookie = stateCookie("a".repeat(64));
    expect(cookie).toContain("HttpOnly; Secure; SameSite=Lax");
    expect(readStateCookie(new Request("https://app.example", { headers: { cookie } }))).toBe("a".repeat(64));
    expect(stateCookie("", true)).toContain("Max-Age=0");
  });
  it("stores only a hash of a cryptographically generated state", async () => {
    const state = randomState();
    expect(state).toMatch(/^[a-f0-9]{64}$/);
    expect(await hashState(state)).not.toBe(state);
    expect(randomState()).not.toBe(state);
  });
  it("encrypts each token and prevents decryption by another owner", async () => {
    const encrypted = await encryptToken("test-only-credential", "test-only-key", "owner-a");
    expect(encrypted).not.toContain("test-only-credential");
    expect(await decryptToken(encrypted, "test-only-key", "owner-a")).toBe("test-only-credential");
    await expect(decryptToken(encrypted, "test-only-key", "owner-b")).rejects.toThrow();
    await expect(decryptToken(encrypted, "another-test-key", "owner-a")).rejects.toThrow();
    expect(await encryptToken("test-only-credential", "test-only-key", "owner-a")).not.toBe(encrypted);
  });
});