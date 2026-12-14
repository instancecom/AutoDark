import { createServer } from "node:http";
import sharp from "sharp";
import { handleMuseMcp } from "./muse-mcp.mjs";

const PORT = Number(process.env.PORT || 8080);
const SECRET = process.env.RENDER_WORKER_SECRET || "";
const BRIDGE_URL = (process.env.RENDER_BRIDGE_URL || "").replace(/\/+$/, "");
const POLL_MS = Number(process.env.RENDER_POLL_MS || 5000);

function send(res, status, body) {
  res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store" });
  res.end(JSON.stringify(body));
}
function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
function escapeXml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[c]);
}
function elementSvg(item) {
  const x = Number(item.x || 0), y = Number(item.y || 0);
  const rotation = Number(item.rotation || 0);
  const transform = rotation ? ` transform="rotate(${rotation} ${x + Number(item.width || 0) / 2} ${y + Number(item.height || 0) / 2})"` : "";
  if (item.type === "shape") {
    return `<rect x="${x}" y="${y}" width="${Number(item.width || 0)}" height="${Number(item.height || 0)}" fill="${escapeXml(item.fill || "#000000")}" opacity="${Math.max(0, Math.min(1, Number(item.opacity ?? 1)))}"${transform}/>`;
  }
  if (item.type === "text") {
    const lines = String(item.text || "").split("\n");
    const size = Math.max(8, Math.min(300, Number(item.fontSize || 48)));
    const lineHeight = size * 1.2;
    const family = escapeXml(item.fontFamily || "Arial, sans-serif");
    return `<text x="${x}" y="${y + size}" fill="${escapeXml(item.fill || "#ffffff")}" font-family="${family}" font-size="${size}"${transform}>${lines.map((line, i) => `<tspan x="${x}" dy="${i === 0 ? 0 : lineHeight}">${escapeXml(line)}</tspan>`).join("")}</text>`;
  }
  if (item.type === "image" && typeof item.src === "string") {
    const match = /^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(item.src);
    if (!match) throw new Error("A moldura ou logo precisa estar incorporada ao projeto em um formato aceito.");
    return `<image href="data:image/${match[1]};base64,${match[2]}" x="${x}" y="${y}" width="${Number(item.width || 1)}" height="${Number(item.height || 1)}" preserveAspectRatio="none"${transform}/>`;
  }
  return "";
}
async function bridge(action, payload = {}, binary = null, jobId = "") {
  if (!BRIDGE_URL || !SECRET) throw new Error("Render bridge não configurada.");
  const response = await fetch(BRIDGE_URL, {
    method: "POST",
    headers: {
      authorization: `Bearer ${SECRET}`,
      ...(binary ? { "content-type": "image/png", "x-render-action": action, "x-render-job-id": jobId } : { "content-type": "application/json" }),
    },
    body: binary || JSON.stringify({ action, ...payload }),
    signal: AbortSignal.timeout(60000),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Render bridge respondeu HTTP ${response.status}.`);
  return data;
}
async function renderImage(job, sourceUrl) {
  if (job.source_bucket !== "autodark-media" || job.output_bucket !== "autodark-media") throw new Error("Bucket de mídia inválido.");
  const source = await fetch(sourceUrl, { signal: AbortSignal.timeout(60000) });
  if (!source.ok) throw new Error("Não foi possível baixar a imagem original do Storage.");
  const input = Buffer.from(await source.arrayBuffer());
  const width = Number(job.design?.width), height = Number(job.design?.height);
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || width > 4096 || height > 4096) {
    throw new Error("Dimensões do projeto inválidas.");
  }
  const crop = job.design?.mediaCrop || { zoom: 1, x: 50, y: 50 };
  const zoom = Math.max(1, Math.min(3, Number(crop.zoom || 1)));
  const resized = await sharp(input).rotate().resize({
    width: Math.ceil(width * zoom), height: Math.ceil(height * zoom), fit: "cover", position: "centre"
  }).png().toBuffer({ resolveWithObject: true });
  const left = Math.max(0, Math.min(resized.info.width - width, Math.round((resized.info.width - width) * Number(crop.x ?? 50) / 100)));
  const top = Math.max(0, Math.min(resized.info.height - height, Math.round((resized.info.height - height) * Number(crop.y ?? 50) / 100)));
  const base = await sharp(resized.data).extract({ left, top, width, height }).png().toBuffer();
  const elements = Array.isArray(job.design?.elements) ? job.design.elements : [];
  const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height}">${elements.map(elementSvg).join("")}</svg>`);
  return sharp(base).composite([{ input: svg }]).png().toBuffer();
}
async function processNextJob() {
  const claimed = await bridge("claim");
  if (!claimed.job) return;
  const job = claimed.job;
  try {
    const output = await renderImage(job, claimed.source_url);
    await bridge("complete", {}, output, job.id);
  } catch (error) {
    const message = error instanceof Error ? error.message.slice(0, 500) : "Falha na renderização.";
    await bridge("fail", { job_id: job.id, error: message });
  }
}

let polling = false;
async function poll() {
  if (polling || !BRIDGE_URL || !SECRET) return;
  polling = true;
  try { await processNextJob(); }
  catch (error) { console.error("Render polling error:", error instanceof Error ? error.message : error); }
  finally { polling = false; }
}
const server = createServer(async (req, res) => {
  if (req.method === "GET" && req.url === "/health") {
    return send(res, 200, { ok: true, service: "autodark-render-worker", bridgeConfigured: Boolean(BRIDGE_URL && SECRET), imageRendering: Boolean(BRIDGE_URL && SECRET), museConnectorConfigured: Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY), videoRendering: false });
  }
  if (req.url === "/mcp") return handleMuseMcp(req, res);
  if (req.method !== "POST" || req.url !== "/internal/wake") return send(res, 404, { error: "Not found" });
  const authorization = req.headers.authorization || "";
  if (!SECRET || !safeEqual(authorization, `Bearer ${SECRET}`)) return send(res, 401, { error: "Unauthorized" });
  void poll();
  return send(res, 202, { accepted: true });
});
server.listen(PORT, "0.0.0.0", () => {
  console.log(`AutoDark render worker listening on ${PORT}`);
  if (BRIDGE_URL && SECRET) setInterval(() => void poll(), POLL_MS).unref();
});
