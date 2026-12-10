-- Allow Instagram publishing to distinguish uploaded photos from videos.
ALTER TABLE public.videos
  ADD COLUMN IF NOT EXISTS media_type text NOT NULL DEFAULT 'video'
  CHECK (media_type IN ('video', 'image'));

CREATE INDEX IF NOT EXISTS videos_owner_media_type
  ON public.videos(user_id, channel_id, media_type);
