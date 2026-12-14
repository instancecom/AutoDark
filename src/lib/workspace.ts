import { createServerFn } from "@tanstack/react-start";
import type { QueryClient } from "@tanstack/react-query";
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
        [channelId ? "eq" : "is"]("channel_id", channelId).is("deleted_at", null).order("created_at", { ascending: false }).limit(200),
      (db.from("frames" as any).select("*").eq("user_id", context.userId) as any)
        [channelId ? "eq" : "is"]("channel_id", channelId).is("deleted_at", null).order("created_at", { ascending: false }).limit(200),
      (db.from("weekly_slots" as any).select("*").eq("user_id", context.userId) as any)
        [channelId ? "eq" : "is"]("channel_id", channelId).order("time"),
      (db.from("publications" as any).select("*").eq("user_id", context.userId) as any)
        [channelId ? "eq" : "is"]("channel_id", channelId).order("scheduled_at").limit(200),
    ]);
    for (const result of [profile, videos, frames, slots, publications])
      if (result.error) throw new Error("Não foi possível carregar seus dados. Tente novamente.");

    // Sign media in batches instead of making one storage request per file.
    const signMany = async (paths: string[]) => {
      if (!paths.length) return new Map<string, string>();
      const { data, error } = await db.storage.from("autodark-media").createSignedUrls(paths, 3600);
      if (error) throw new Error("Não foi possível abrir os arquivos.");
      return new Map((data ?? []).map((item) => [item.path, item.signedUrl]));
    };
    const videoRows = videos.data ?? [];
    const frameRows = frames.data ?? [];
    const [videoUrls, frameUrls] = await Promise.all([
      signMany(videoRows.map((video: any) => video.path)),
      signMany(frameRows.map((frame: any) => frame.path)),
    ]);
    const withSignedUrl = (item: any, urls: Map<string, string>) => {
      const url = urls.get(item.path);
      if (!url) throw new Error("Não foi possível abrir um dos arquivos.");
      return { ...item, url };
    };

    const userEmail = typeof context.claims.email === "string" ? context.claims.email.toLowerCase() : "";
    const isAdmin = userEmail === "instance.com@gmail.com";

    return {
      profile: profile.data,
      isAdmin,
      userId: context.userId,
      channelId,
      videos: videoRows.map((video: any) => withSignedUrl(video, videoUrls)),
      frames: frameRows.map((frame: any) => withSignedUrl(frame, frameUrls)),
      slots: slots.data ?? [],
      publications: publications.data ?? [],
      accounts,
    };
  });
export type WorkspaceData = Awaited<ReturnType<typeof getWorkspace>>;

// Share the workspace payload between authenticated pages. Previously every route
// called getWorkspace independently, repeating six database reads and signing up
// to 400 media URLs even when the user was only switching sections.
export async function loadWorkspace(queryClient: QueryClient, channelId?: string) {
  const workspace = await queryClient.ensureQueryData({
    queryKey: ["workspace", channelId ?? "current"],
    queryFn: () => getWorkspace({ data: { channelId } }),
    staleTime: 30_000,
  });

  // Alias the initial "current account" result under its resolved channel id,
  // so links that include that id reuse the same payload instead of refetching.
  if (!channelId && workspace.channelId) {
    queryClient.setQueryData(["workspace", workspace.channelId], workspace);
  }

  return workspace;
}
export function pageHead(title: string, description: string) {
  return {
    meta: [
      { title: `${title} · AutoDark` },
      { name: "description", content: description },
      { property: "og:title", content: `${title} · AutoDark` },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { property: "og:site_name", content: "AutoDark" },
      { property: "og:locale", content: "pt_BR" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  };
}
