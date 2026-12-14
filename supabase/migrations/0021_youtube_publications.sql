-- YouTube publishing workspace: drafts and scheduled metadata, isolated per user.
CREATE TABLE IF NOT EXISTS public.youtube_publications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 100),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 5000),
  format text NOT NULL DEFAULT 'short' CHECK (format IN ('short','video')),
  visibility text NOT NULL DEFAULT 'private' CHECK (visibility IN ('private','unlisted','public')),
  video_url text,
  scheduled_at timestamptz,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','scheduled','published','failed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT youtube_scheduled_requires_date CHECK (status <> 'scheduled' OR scheduled_at IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS youtube_publications_user_created_idx
  ON public.youtube_publications(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS youtube_publications_due_idx
  ON public.youtube_publications(scheduled_at)
  WHERE status = 'scheduled';
ALTER TABLE public.youtube_publications ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users manage own YouTube publications" ON public.youtube_publications;
CREATE POLICY "Users manage own YouTube publications"
  ON public.youtube_publications FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid()) OR public.is_autodark_admin())
  WITH CHECK (user_id = (SELECT auth.uid()) OR public.is_autodark_admin());
GRANT SELECT, INSERT, UPDATE, DELETE ON public.youtube_publications TO authenticated;
