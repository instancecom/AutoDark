import { createServerFn } from "@tanstack/react-start";
import type { QueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const getWorkspace = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({
    channelId: z.string().uuid().optional(),
    includeMedia: z.boolean().optional(),
  }).optional())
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

    // Core workspace data is kept light. Large media collections are fetched only
    // by the library and publication screens that actually need their signed URLs.
    const [profile, slots, publications] = await Promise.all([
      db.from("profiles").select("*").eq("id", context.userId).single(),
      (db.from("weekly_slots" as any).select("*").eq("user_id", context.userId) as any)
        [channelId ? "eq" : "is"]("channel_id", channelId).order("time"),
      (db.from("publications" as any).select("*").eq("user_id", context.userId) as any)
        [channelId ? "eq" : "is"]("channel_id", channelId).order("scheduled_at").limit(200),
    ]);
    if (profile.error || slots.error || publications.error)
      throw new Error("Não foi possível carregar seus dados. Tente novamente.");

    let videoRows: any[] = [];
    let frameRows: any[] = [];

    if (data?.includeMedia) {
      const [videos, frames] = await Promise.all([
        (db.from("videos" as any).select("*").eq("user_id", context.userId) as any)
          [channelId ? "eq" : "is"]("channel_id", channelId).order("created_at", { ascending: false }).limit(200),
        (db.from("frames" as any).select("*").eq("user_id", context.userId) as any)
          [channelId ? "eq" : "is"]("channel_id", channelId).order("created_at", { ascending: false }).limit(200),
      ]);
      if (videos.error || frames.error)
        throw new Error("Não foi possível carregar seus arquivos. Tente novamente.");

      const rawVideos = videos.data ?? [];
      const rawFrames = frames.data ?? [];
      const signMany = async (paths: string[]) => {
        if (!paths.length) return new Map<string, string>();
        const { data: signed, error } = await db.storage.from("autodark-media").createSignedUrls(paths, 3600);
        if (error) throw new Error("Não foi possível abrir os arquivos.");
        return new Map((signed ?? []).map((item) => [item.path, item.signedUrl]));
      };
      const [videoUrls, frameUrls] = await Promise.all([
        signMany(rawVideos.map((video: any) => video.path)),
        signMany(rawFrames.map((frame: any) => frame.path)),
      ]);
      const withSignedUrl = (item: any, urls: Map<string, string>) => {
        const url = urls.get(item.path);
        if (!url) throw new Error("Não foi possível abrir um dos arquivos.");
        return { ...item, url };
      };
      videoRows = rawVideos.map((video: any) => withSignedUrl(video, videoUrls));
      frameRows = rawFrames.map((frame: any) => withSignedUrl(frame, frameUrls));
    }

    const userEmail = typeof context.claims.email === "string" ? context.claims.email.toLowerCase() : "";
    const isAdmin = userEmail === "instance.com@gmail.com";

    return {
      profile: profile.data,
      isAdmin,
      userId: context.userId,
      channelId,
      videos: videoRows,
      frames: frameRows,
      slots: slots.data ?? [],
      publications: publications.data ?? [],
      accounts,
    };
  });

export type WorkspaceData = Awaited<ReturnType<typeof getWorkspace>>;

// Reuse the workspace query between sections. Media is an explicit opt-in so
// ordinary navigation never downloads hundreds of rows or signs unused files.
export async function loadWorkspace(queryClient: QueryClient, channelId?: string, includeMedia = false) {
  const workspace = await queryClient.ensureQueryData({
    queryKey: ["workspace", channelId ?? "current", includeMedia ? "with-media" : "light"],
    queryFn: () => getWorkspace({ data: { channelId, includeMedia } }),
    staleTime: 30_000,
  });

  if (!channelId && workspace.channelId) {
    queryClient.setQueryData(
      ["workspace", workspace.channelId, includeMedia ? "with-media" : "light"],
      workspace,
    );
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
