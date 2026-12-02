import type { Json } from "@/integrations/supabase/types";
export interface CaptionDraft {
  caption: string;
  title: string;
  hashtags: string;
}
export const emptyCaption: CaptionDraft = { caption: "", title: "", hashtags: "" };
function object(value: Json | undefined): Record<string, Json | undefined> {
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}
export function readCaption(metadata: Json, platform: string): CaptionDraft {
  const root = object(metadata);
  const platforms = object(root["platforms"]);
  const draft = object(platforms[platform] ?? (root["platform"] === platform ? root : {}));
  return {
    caption: typeof draft["caption"] === "string" ? draft["caption"] : "",
    title: typeof draft["title"] === "string" ? draft["title"] : "",
    hashtags: typeof draft["hashtags"] === "string" ? draft["hashtags"] : "",
  };
}
export function saveCaption(metadata: Json, platform: string, draft: CaptionDraft): Record<string, Json | undefined> {
  const root = object(metadata);
  return {
    ...root,
    platform,
    platforms: { ...object(root["platforms"]), [platform]: { ...draft } },
  };
}
