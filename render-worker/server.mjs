import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { writeFile, readFile, unlink } from "node:fs/promises";
import sharp from "sharp";
import { createClient } from "@supabase/supabase-js";

const PORT = Number(process.env.PORT || 8080);
const SECRET = process.env.RENDER_WORKER_SECRET || "";
const SUPABASE_URL = process.env.SUPABASE_URL || "";
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
const POLL_MS = Number(process.env.RENDER_POLL_MS || 5000);
const MAX_ATTEMPTS = 3;
const supabase = SUPABASE_URL && SERVICE_KEY
  ? createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false, autoRefreshToken: false } })
  : null;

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
function decodeDataUrl(value) {
  const match = /^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(value || "");
  if (!match) throw new Error("A imagem importada no projeto não está em um formato aceito.");
  return Buffer.from(match[2], "base64");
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
    const data = item.src.startsWith("data:image/") ? item.src : "";
    if (!data) throw new Error("A moldura ou logo precisa estar incorporada ao projeto para renderização.");
    return `<image href="${data}" x="${x}" y="${y}" width="${Number(item.width || 1)}" height="${Number(item.height || 1)}" preserveAspectRatio="none"${transform}/>`;
  }
  return "";
}
async function renderImage(job) {
  if (job.source_bucket !== "autodark-media" || job.output_bucket !== "autodark-media") throw new Error("Bucket de mídia inválido.");
  if (!job.video_id) throw new Error("O projeto precisa estar vinculado a uma mídia da biblioteca.");
  const { data: media, error: mediaError } = await supabase.from("videos")
    .select("id, user_id, path, media_type").eq("id", job.video_id).eq("user_id", job.user_id).maybeSingle();
  if (mediaError || !media || media.path !== job.source_path || media.media_type !== "image") {
    throw new Error("A mídia de origem não pertence a este usuário ou não é uma imagem.");
  }
  const source = await supabase.storage.from(job.source_bucket).download(job.source_path);
  if (source.error || !source.data) throw new Error("Não foi possível baixar a imagem original.");
  const input = Buffer.from(await source.data.arrayBuffer());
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
  const output = await sharp(base).composite([{ input: svg }]).png().toBuffer();
  const outputPath = `renders/${job.user_id}/${job.id}.png`;
  const uploaded = await supabase.storage.from(job.output_bucket).upload(outputPath, output, {
    contentType: "image/png", upsert: true, cacheControl: "3600"
  });
  if (uploaded.error) throw new Error("Não foi possível salvar a imagem renderizada.");
  return outputPath;
}
async function processNextJob() {
  if (!supabase) return;
  const { data: jobs, error } = await supabase.from("render_jobs")
    .select("*").eq("status", "queued").eq("media_kind", "image")
    .lt("attempts", MAX_ATTEMPTS).order("created_at").limit(1);
  if (error || !jobs?.length) return;
  const job = jobs[0];
  const { data: claimed, error: claimError } = await supabase.from("render_jobs")
    .update({ status: "processing", attempts: Number(job.attempts || 0) + 1, started_at: new Date().toISOString(), updated_at: new Date().toISOString(), error: null })
    .eq("id", job.id).eq("status", "queued").select("*").maybeSingle();
  if (claimError || !claimed) return;
  try {
    const outputPath = await renderImage(claimed);
    await supabase.from("render_jobs").update({
      status: "completed", output_path: outputPath, completed_at: new Date().toISOString(), updated_at: new Date().toISOString()
    }).eq("id", claimed.id);
  } catch (error) {
    const message = error instanceof Error ? error.message.slice(0, 500) : "Falha na renderização.";
    await supabase.from("render_jobs").update({
      status: Number(claimed.attempts) >= MAX_ATTEMPTS ? "failed" : "queued",
      error: message, updated_at: new Date().toISOString()
    }).eq("id", claimed.id);
  }
}

let polling = false;
const server = createServer(async (req, res) => {
  if (req.method === "GET" && req.url === "/health") return send(res, 200, { ok: true, service: "autodark-render-worker", imageRendering: Boolean(supabase), videoRendering: false });
  if (req.method !== "POST" || req.url !== "/internal/wake") return send(res, 404, { error: "Not found" });
  const authorization = req.headers.authorization || "";
  if (!SECRET || !safeEqual(authorization, `Bearer ${SECRET}`)) return send(res, 401, { error: "Unauthorized" });
  if (!polling) {
    polling = true;
    void processNextJob().finally(() => { polling = false; });
  }
  return send(res, 202, { accepted: true });
});
server.listen(PORT, "0.0.0.0", () => {
  console.log(`AutoDark render worker listening on ${PORT}`);
  if (supabase) setInterval(() => {
    if (polling) return;
    polling = true;
    void processNextJob().finally(() => { polling = false; });
  }, POLL_MS).unref();
});
