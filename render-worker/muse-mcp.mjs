import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

const SUPABASE_URL = (process.env.SUPABASE_URL || "").replace(/\/+$/, "");
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
const PROTOCOL_VERSION = "2025-06-18";
const MAX_BODY = 1024 * 1024;
const rateBuckets = new Map();

function consumeRateLimit(userId) {
  const now = Date.now();
  const bucket = rateBuckets.get(userId);
  if (!bucket || now - bucket.startedAt >= 60_000) {
    rateBuckets.set(userId, { startedAt: now, count: 1 });
    if (rateBuckets.size > 5000) {
      for (const [key, value] of rateBuckets) if (now - value.startedAt >= 60_000) rateBuckets.delete(key);
    }
    return true;
  }
  if (bucket.count >= 60) return false;
  bucket.count += 1;
  return true;
}

async function audit(user, eventType, sourceId, message, payload = {}) {
  try {
    await db("muse_connector_events", {
      method: "POST",
      headers: { prefer: "return=minimal" },
      body: { user_id: user.user_id, source_type: "muse_connector", source_id: sourceId, event_type: eventType, message, payload },
    });
  } catch (error) {
    console.error("Muse audit write failed:", error instanceof Error ? error.message : error);
  }
}

function send(res, status, body) {
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "mcp-protocol-version": PROTOCOL_VERSION,
  });
  res.end(JSON.stringify(body));
}

function jsonRpc(id, result) {
  return { jsonrpc: "2.0", id, result };
}

function rpcError(id, code, message) {
  return { jsonrpc: "2.0", id, error: { code, message } };
}

async function readJson(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) throw new Error("Request body too large.");
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

function secureEqual(a, b) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

async function db(path, options = {}) {
  if (!SUPABASE_URL || !SERVICE_KEY) throw new Error("Muse connector database is not configured.");
  const response = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    method: options.method || "GET",
    headers: {
      apikey: SERVICE_KEY,
      authorization: `Bearer ${SERVICE_KEY}`,
      "content-type": "application/json",
      ...(options.headers || {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
    signal: AbortSignal.timeout(15000),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`Database request failed (${response.status}).`);
  return text ? JSON.parse(text) : [];
}

async function authenticate(req) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token.startsWith("ad_muse_") || token.length > 160) return null;
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const rows = await db(`muse_connector_tokens?token_hash=eq.${tokenHash}&revoked_at=is.null&select=id,user_id,scopes,is_admin&limit=1`);
  const credential = rows[0];
  if (!credential) return null;

  if (!credential.is_admin) {
    const profiles = await db(`profiles?id=eq.${credential.user_id}&select=plan,subscription_status&limit=1`);
    const profile = profiles[0];
    if (profile?.plan !== "complete" || !["active", "trialing"].includes(profile.subscription_status)) {
      return null;
    }
  }

  await db(`muse_connector_tokens?id=eq.${credential.id}`, {
    method: "PATCH",
    headers: { prefer: "return=minimal" },
    body: { last_used_at: new Date().toISOString() },
  });
  return credential;
}

const tools = [
  {
    name: "autodark_get_overview",
    description: "Read a summary of the authenticated user's AutoDark account: connected social accounts, scheduled publication records, and short-link totals. Does not change data.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  },
  {
    name: "autodark_list_short_links",
    description: "List the authenticated user's short links and their current click totals.",
    inputSchema: { type: "object", properties: { limit: { type: "integer", minimum: 1, maximum: 50, default: 20 } }, additionalProperties: false },
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  },
  {
    name: "autodark_get_link_performance",
    description: "Read click performance for one of the authenticated user's short links. Requires the short-link ID.",
    inputSchema: { type: "object", properties: { link_id: { type: "string", format: "uuid" } }, required: ["link_id"], additionalProperties: false },
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  },
  {
    name: "autodark_list_notifications",
    description: "Read recent publication status notifications from the authenticated user's AutoDark account. Returns status changes recorded by AutoDark; it does not send messages or publish content.",
    inputSchema: { type: "object", properties: { limit: { type: "integer", minimum: 1, maximum: 50, default: 20 } }, additionalProperties: false },
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  },
  {
    name: "autodark_create_short_link",
    description: "Create a short link in the authenticated user's AutoDark account. This changes account data; confirm the destination URL and title with the user before calling.",
    inputSchema: { type: "object", properties: { destination_url: { type: "string", format: "uri", maxLength: 2048 }, title: { type: "string", maxLength: 120 } }, required: ["destination_url"], additionalProperties: false },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
  },
  {
    name: "autodark_set_short_link_status",
    description: "Pause or resume one of the authenticated user's short links. This changes whether the link redirects visitors.",
    inputSchema: { type: "object", properties: { link_id: { type: "string", format: "uuid" }, active: { type: "boolean" } }, required: ["link_id", "active"], additionalProperties: false },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  },
];

function textResult(value, isError = false) {
  return { content: [{ type: "text", text: JSON.stringify(value) }], isError };
}

async function callTool(user, name, args = {}) {
  const canRead = (user.scopes || []).includes("read");
  const canWrite = (user.scopes || []).includes("write");
  if (name.startsWith("autodark_get_") || name === "autodark_list_short_links" || name === "autodark_list_notifications") {
    if (!canRead) throw new Error("This connection does not have read permission.");
  } else if (!canWrite) {
    throw new Error("This connection does not have write permission.");
  }

  if (name === "autodark_get_overview") {
    const [accounts, publications, links] = await Promise.all([
      db(`social_accounts?user_id=eq.${user.user_id}&status=eq.connected&select=id&limit=1000`),
      db(`publications?user_id=eq.${user.user_id}&select=id&limit=1000`),
      db(`short_links?user_id=eq.${user.user_id}&select=id,clicks_count&limit=1000`),
    ]);
    return {
      connected_social_accounts: accounts.length,
      publication_records: publications.length,
      short_links: links.length,
      tracked_clicks: links.reduce((sum, link) => sum + Number(link.clicks_count || 0), 0),
    };
  }

  if (name === "autodark_list_short_links") {
    const limit = Math.max(1, Math.min(50, Number(args.limit || 20)));
    return await db(`short_links?user_id=eq.${user.user_id}&select=id,code,title,destination_url,is_active,clicks_count,created_at,last_clicked_at&order=created_at.desc&limit=${limit}`);
  }

  if (name === "autodark_list_notifications") {
    const limit = Math.max(1, Math.min(50, Number(args.limit || 20)));
    return await db(`muse_connector_events?user_id=eq.${user.user_id}&select=id,source_type,source_id,event_type,message,payload,created_at&order=created_at.desc&limit=${limit}`);
  }

  if (name === "autodark_get_link_performance") {
    if (typeof args.link_id !== "string") throw new Error("A valid link_id is required.");
    const rows = await db(`short_links?id=eq.${encodeURIComponent(args.link_id)}&user_id=eq.${user.user_id}&select=id,code,title,clicks_count,last_clicked_at,is_active&limit=1`);
    if (!rows[0]) throw new Error("Short link not found in this account.");
    return rows[0];
  }

  if (name === "autodark_create_short_link") {
    const destination = new URL(String(args.destination_url || ""));
    if (!["http:", "https:"].includes(destination.protocol)) throw new Error("Only HTTP and HTTPS destinations are allowed.");
    const title = String(args.title || "").trim().slice(0, 120);
    const code = `ad${randomBytes(5).toString("hex")}`;
    const rows = await db("short_links?select=id,code,title,destination_url,is_active,created_at", {
      method: "POST",
      headers: { prefer: "return=representation" },
      body: { user_id: user.user_id, code, title, destination_url: destination.toString(), is_active: true },
    });
    const created = rows[0] || { created: true, code };
    await audit(user, "short_link_created", created.id || null, "Um link curto foi criado pelo Meta Muse.", { code });
    return created;
  }

  if (name === "autodark_set_short_link_status") {
    if (typeof args.link_id !== "string" || typeof args.active !== "boolean") throw new Error("A link ID and active status are required.");
    const rows = await db(`short_links?id=eq.${encodeURIComponent(args.link_id)}&user_id=eq.${user.user_id}&select=id,code,is_active`, {
      method: "PATCH",
      headers: { prefer: "return=representation" },
      body: { is_active: args.active, updated_at: new Date().toISOString() },
    });
    if (!rows[0]) throw new Error("Short link not found in this account.");
    await audit(
      user,
      args.active ? "short_link_resumed" : "short_link_paused",
      rows[0].id,
      args.active ? "Um link curto foi reativado pelo Meta Muse." : "Um link curto foi pausado pelo Meta Muse.",
      { code: rows[0].code, active: args.active },
    );
    return rows[0];
  }

  throw new Error("Unknown AutoDark tool.");
}

export async function handleMuseMcp(req, res) {
  if (req.method !== "POST") {
    return send(res, 405, { error: "Use POST for the Muse connector endpoint." });
  }
  let message;
  try {
    message = await readJson(req);
  } catch {
    return send(res, 400, { error: "Invalid or oversized JSON request." });
  }
  if (!message || message.jsonrpc !== "2.0" || typeof message.method !== "string") {
    return send(res, 400, { error: "Invalid JSON-RPC request." });
  }
  if (message.method === "notifications/initialized" || message.method === "notifications/cancelled") {
    res.writeHead(202, { "cache-control": "no-store" });
    return res.end();
  }

  let user;
  try {
    user = await authenticate(req);
  } catch (error) {
    console.error("Muse authentication error:", error instanceof Error ? error.message : error);
    return send(res, 503, { error: "Muse connector authentication is temporarily unavailable." });
  }
  if (!user) return send(res, 401, { error: "Invalid, revoked, or ineligible AutoDark connection." });
  if (!consumeRateLimit(user.user_id)) return send(res, 429, { error: "Rate limit exceeded. Try again in one minute." });

  const id = message.id ?? null;
  try {
    if (message.method === "initialize") {
      return send(res, 200, jsonRpc(id, {
        protocolVersion: PROTOCOL_VERSION,
        capabilities: { tools: {} },
        serverInfo: { name: "autodark-muse-connector", version: "0.1.0" },
        instructions: "Connects Muse to the signed-in user's AutoDark account. Every query is tenant-scoped. Writes change only that user's AutoDark data.",
      }));
    }
    if (message.method === "ping") return send(res, 200, jsonRpc(id, {}));
    if (message.method === "tools/list") return send(res, 200, jsonRpc(id, { tools }));
    if (message.method === "tools/call") {
      const name = message.params?.name;
      if (!tools.some((tool) => tool.name === name)) {
        return send(res, 200, jsonRpc(id, { ...textResult({ error: "Unknown tool." }, true) }));
      }
      try {
        const result = await callTool(user, name, message.params?.arguments || {});
        return send(res, 200, jsonRpc(id, textResult(result)));
      } catch (error) {
        return send(res, 200, jsonRpc(id, textResult({ error: error instanceof Error ? error.message : "Tool failed." }, true)));
      }
    }
    return send(res, 200, rpcError(id, -32601, "Method not found."));
  } catch (error) {
    console.error("Muse MCP request failed:", error instanceof Error ? error.message : error);
    return send(res, 200, rpcError(id, -32603, "Internal connector error."));
  }
}
