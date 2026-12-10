import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const getWorkspace = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ channelId: z.string().uuid().optional() }).optional())
  .handler(async ({ context, data }) => {
    const db = context.supabase;
    const { data: accountRows, error: accountsError } = await db.from("social_accounts" as any)
      .select("id, platform, provider_account_id, username, status, connected_at, paused")
      .eq("user_id", context.userId).order("connected_at");
    if (accountsError) throw new Error("Não foi possível carregar suas contas. Tente novamente.");
    const accounts = accountRows ?? [];
    const requested = data?.channelId;
    const active = accounts.find((account) => account.id === requested && account.platform === "instagram")
      ?? accounts.find((account) => account.platform === "instagram" && account.status === "connected")
      ?? accounts.find((account) => account.platform === "instagram")
      ?? null;
    const channelId = active?.id ?? null;
    const [profile, videos, frames, slots, publications] = await Promise.all([
      db.from("profiles").select("*").eq("id", context.userId).single(),
      (db.from("videos" as any).select("*").eq("user_id", context.userId) as any)
        [channelId ? "eq" : "is"]("channel_id", channelId).order("created_at", { ascending: false }).limit(200),
      (db.from("frames" as any).select("*").eq("user_id", context.userId) as any)
        [channelId ? "eq" : "is"]("channel_id", channelId).order("created_at", { ascending: false }).limit(200),
      (db.from("weekly_slots" as any).select("*").eq("user_id", context.userId) as any)
        [channelId ? "eq" : "is"]("channel_id", channelId).order("time"),
      (db.from("publications" as any).select("*").eq("user_id", context.userId) as any)
        [channelId ? "eq" : "is"]("channel_id", channelId).order("scheduled_at").limit(200),
    ]);
    for (const result of [profile, videos, frames, slots, publications])
      if (result.error) throw new Error("Não foi possível carregar seus dados. Tente novamente.");
    const sign = async (path: string) => {
      const { data, error } = await db.storage.from("autodark-media").createSignedUrl(path, 3600);
      if (error) throw new Error("Não foi possível abrir o arquivo.");
      return data.signedUrl;
    };
    return {
      profile: profile.data,
      userId: context.userId,
      channelId,
      videos: await Promise.all((videos.data ?? []).map(async (v: any) => ({ ...v, url: await sign(v.path) }))),
      frames: await Promise.all((frames.data ?? []).map(async (f: any) => ({ ...f, url: await sign(f.path) }))),
      slots: slots.data ?? [],
      publications: publications.data ?? [],
      accounts,
    };
  });
export type WorkspaceData = Awaited<ReturnType<typeof getWorkspace>>;
export function pageHead(title: string, description: string) {
  return {
    meta: [
      { title: `${title} · AutoDark` },
      { name: "description", content: description },
      { property: "og:title", content: `${title} · AutoDark` },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  };
}
