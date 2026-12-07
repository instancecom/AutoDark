<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Application architecture
- Keep private workspace pages under the authenticated layout and validate all private server functions with the generated auth middleware; UI gates alone do not protect data.
- Store original media in a private owner-prefixed storage bucket and sign read URLs server-side; never expose private files publicly.
- Instagram publishing runs from a managed cron (every 5 min) hitting /api/public/jobs/publish: phase 1 reserves the oldest unpublished video per due slot (unique user/platform/scheduled_at index) and creates a Reels container; phase 2 publishes FINISHED containers. Keeps each tick short for the worker limit.
- Frames are not burned into videos yet (no renderer); publishing posts the original file until a real renderer exists.
- Instagram uses Meta Unified Login with a configuration ID and Business Integration System User tokens; do not substitute the legacy Facebook Page or Instagram Login flows.
- Bind OAuth state to a Secure HttpOnly SameSite=Lax browser cookie and an expiring owner-scoped database hash, atomically consumed by the callback, to prevent CSRF and replay.
- Encrypt social tokens with AES-GCM and owner/platform additional data; only service-role operations may access credentials, while owner-RLS account metadata powers the UI.
- Persist verified Instagram account metadata and encrypted credentials in one server-only database operation, so partial failures never show a connected account.
