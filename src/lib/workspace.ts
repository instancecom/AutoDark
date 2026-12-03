import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
export const getWorkspace = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const db = context.supabase;
    const [profile, videos, frames, slots, publications, accounts] = await Promise.all([
      db.from("profiles").select("*").eq("id", context.userId).single(),
      db.from("videos").select("*").order("created_at", { ascending: false }).limit(200),
      db.from("frames").select("*").order("created_at", { ascending: false }).limit(200),
      db.from("weekly_slots").select("*").order("time"),
      db.from("publications").select("*").order("scheduled_at").limit(200),
      db.from("social_accounts").select("id, platform, provider_account_id, username, status, connected_at").order("connected_at"),
    ]);
    for (const result of [profile, videos, frames, slots, publications, accounts])
      if (result.error) throw new Error("Não foi possível carregar seus dados. Tente novamente.");
    const sign = async (path: string) => {
      const { data, error } = await db.storage.from("autodark-media").createSignedUrl(path, 3600);
      if (error) throw new Error("Não foi possível abrir o arquivo.");
      return data.signedUrl;
    };
    return {
      profile: profile.data,
      userId: context.userId,
      videos: await Promise.all(
        (videos.data ?? []).map(async (v) => ({ ...v, url: await sign(v.path) })),
      ),
      frames: await Promise.all(
        (frames.data ?? []).map(async (f) => ({ ...f, url: await sign(f.path) })),
      ),
      slots: slots.data ?? [],
      publications: publications.data ?? [],
      accounts: accounts.data ?? [],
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
