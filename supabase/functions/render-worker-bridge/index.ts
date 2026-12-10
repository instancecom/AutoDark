import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "authorization, content-type, x-render-action, x-render-job-id",
  "access-control-allow-methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "content-type": "application/json", "cache-control": "no-store" } });

function constantTimeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const expectedSecret = Deno.env.get("RENDER_WORKER_SECRET") ?? "";
  const receivedSecret = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!expectedSecret || !constantTimeEqual(receivedSecret, expectedSecret)) {
    return json({ error: "Unauthorized" }, 401);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  // New Supabase projects expose named secret keys; older projects expose the legacy service-role key.
  let adminKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? Deno.env.get("SUPABASE_SECRET_KEY") ?? "";
  if (!adminKey) {
    try {
      const secretKeys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
      adminKey = secretKeys.default ?? "";
    } catch {
      adminKey = "";
    }
  }
  if (!supabaseUrl || !adminKey) {
    console.error("Lovable Cloud did not inject the required internal Supabase environment variables.");
    return json({ error: "As credenciais internas do Lovable Cloud não estão disponíveis para esta função." }, 503);
  }
  const supabase = createClient(supabaseUrl, adminKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        const headers = new Headers(input instanceof Request ? input.headers : undefined);
        if (init?.headers) new Headers(init.headers).forEach((value, key) => headers.set(key, value));
        // Supabase's new sb_secret_* keys belong in apikey, not Authorization.
        if (adminKey.startsWith("sb_secret_") && headers.get("Authorization") === `Bearer ${adminKey}`) {
          headers.delete("Authorization");
        }
        return fetch(input, { ...init, headers });
      },
    },
  });

  const action = req.headers.get("x-render-action") ?? (await req.clone().json().catch(() => ({}))).action;
  try {
    if (action === "claim") {
      // Recover jobs abandoned by a terminated worker.
      await supabase.from("render_jobs")
        .update({ status: "queued", error: "Renderização retomada após interrupção.", updated_at: new Date().toISOString() })
        .eq("status", "processing")
        .lt("started_at", new Date(Date.now() - 20 * 60 * 1000).toISOString())
        .lt("attempts", 3);

      const { data: candidates, error: listError } = await supabase.from("render_jobs")
        .select("*").eq("status", "queued").eq("media_kind", "image")
        .lt("attempts", 3).order("created_at", { ascending: true }).limit(1);
      if (listError) throw listError;
      const candidate = candidates?.[0];
      if (!candidate) return json({ job: null });

      const now = new Date().toISOString();
      const { data: job, error: claimError } = await supabase.from("render_jobs")
        .update({ status: "processing", attempts: Number(candidate.attempts || 0) + 1, started_at: now, updated_at: now, error: null })
        .eq("id", candidate.id).eq("status", "queued").select("*").maybeSingle();
      if (claimError) throw claimError;
      if (!job) return json({ job: null });

      const { data: media, error: mediaError } = await supabase.from("videos")
        .select("id, user_id, path, media_type")
        .eq("id", job.video_id).eq("user_id", job.user_id).maybeSingle();
      if (mediaError || !media || media.path !== job.source_path || media.media_type !== "image") {
        await supabase.from("render_jobs").update({
          status: "failed", error: "A mídia de origem não pertence ao usuário ou não é uma imagem.",
          updated_at: new Date().toISOString(),
        }).eq("id", job.id);
        return json({ job: null });
      }

      if (job.source_bucket !== "autodark-media" || job.output_bucket !== "autodark-media") {
        await supabase.from("render_jobs").update({ status: "failed", error: "Bucket de mídia inválido." }).eq("id", job.id);
        return json({ job: null });
      }
      const { data: signed, error: signedError } = await supabase.storage
        .from(job.source_bucket).createSignedUrl(job.source_path, 300);
      if (signedError || !signed?.signedUrl) throw signedError ?? new Error("Não foi possível gerar URL temporária para a imagem.");
      return json({ job, source_url: signed.signedUrl });
    }

    if (action === "complete") {
      const jobId = req.headers.get("x-render-job-id") ?? "";
      if (!/^[0-9a-f-]{36}$/i.test(jobId)) return json({ error: "ID de renderização inválido." }, 400);
      const { data: job, error: jobError } = await supabase.from("render_jobs")
        .select("id, user_id, output_bucket, status").eq("id", jobId).maybeSingle();
      if (jobError || !job || job.status !== "processing" || job.output_bucket !== "autodark-media") {
        return json({ error: "Renderização não encontrada ou não está em processamento." }, 404);
      }
      const bytes = new Uint8Array(await req.arrayBuffer());
      if (!bytes.length || bytes.length > 25 * 1024 * 1024) return json({ error: "Arquivo de saída vazio ou maior que 25 MB." }, 413);
      const outputPath = `renders/${job.user_id}/${job.id}.png`;
      const { error: uploadError } = await supabase.storage.from(job.output_bucket).upload(outputPath, bytes, {
        contentType: "image/png", upsert: true, cacheControl: "3600",
      });
      if (uploadError) throw uploadError;
      const now = new Date().toISOString();
      const { error: updateError } = await supabase.from("render_jobs").update({
        status: "completed", output_path: outputPath, completed_at: now, updated_at: now, error: null,
      }).eq("id", job.id).eq("status", "processing");
      if (updateError) throw updateError;
      return json({ completed: true, output_path: outputPath });
    }

    if (action === "fail") {
      const body = await req.json();
      const jobId = String(body.job_id ?? "");
      const message = String(body.error ?? "Falha na renderização.").slice(0, 500);
      if (!/^[0-9a-f-]{36}$/i.test(jobId)) return json({ error: "ID de renderização inválido." }, 400);
      const { data: job, error: jobError } = await supabase.from("render_jobs")
        .select("id, attempts, status").eq("id", jobId).maybeSingle();
      if (jobError || !job || job.status !== "processing") return json({ error: "Renderização não encontrada." }, 404);
      const nextStatus = Number(job.attempts) >= 3 ? "failed" : "queued";
      const { error } = await supabase.from("render_jobs").update({
        status: nextStatus, error: message, updated_at: new Date().toISOString(),
      }).eq("id", job.id).eq("status", "processing");
      if (error) throw error;
      return json({ saved: true, status: nextStatus });
    }

    return json({ error: "Ação inválida." }, 400);
  } catch (error) {
    console.error("Render worker bridge error:", error);
    return json({ error: error instanceof Error ? error.message : "Erro interno da ponte de renderização." }, 500);
  }
});
