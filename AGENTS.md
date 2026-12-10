## Application architecture
- Keep private workspace pages under the authenticated layout and validate all private server functions with the generated auth middleware; UI gates alone do not protect data.
- Store original media in a private owner-prefixed storage bucket and sign read URLs server-side; never expose private files publicly.
- Instagram publishing runs from a managed cron (every 5 min) hitting /api/public/jobs/publish: phase 1 reserves the oldest unpublished video per due slot (unique user/platform/scheduled_at index) and creates a Reels container; phase 2 publishes FINISHED containers. Keeps each tick short for the worker limit.
- Frames are not burned into videos yet (no renderer); publishing posts the original file until a real renderer exists.
- Instagram uses Meta Unified Login with a configuration ID and Business Integration System User tokens; do not substitute the legacy Facebook Page or Instagram Login flows.
- Bind OAuth state to a Secure HttpOnly SameSite=Lax browser cookie and an expiring owner-scoped database hash, atomically consumed by the callback, to prevent CSRF and replay.
- Encrypt social tokens with AES-GCM and owner/platform additional data; only service-role operations may access credentials, while owner-RLS account metadata powers the UI.
- Persist verified Instagram account metadata and encrypted credentials in one server-only database operation, so partial failures never show a connected account.
