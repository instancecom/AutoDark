# Meta Muse connector

This service is an MCP Streamable HTTP endpoint hosted by the existing AutoDark render-worker Cloud Run service. It does not use Supabase Edge Functions.

## Endpoint

`POST https://<existing-cloud-run-service-url>/mcp`

The service URL must be public HTTPS. Keep the existing `/health` and `/internal/wake` routes unchanged.

## Required Cloud Run environment

- `SUPABASE_URL`: the existing Lovable Cloud project URL.
- `SUPABASE_SERVICE_ROLE_KEY`: the server-only service-role key for that same Lovable Cloud project. Store it as a Cloud Run secret; never expose it in the browser or repository.
- Existing render-worker variables remain unchanged.

After deployment, `GET /health` should report `museConnectorConfigured: true`.

## User authentication

The AutoDark settings screen generates a per-user credential through `create_muse_connector_token()`. Only active Complete subscriptions and the AutoDark administrator can generate one. The raw credential is shown once; only its SHA-256 hash is stored. Generating a replacement revokes the previous credential. Users can revoke access at any time.

The connector checks the user's current plan on every request and scopes every database query to the authenticated `user_id`. It limits each user to 60 requests per minute and records write actions in the activity feed. The service-role key is never returned to Muse.

For a Muse platform submission, document the API-key authentication as a per-user bearer credential. The exact credential-entry UX and supported authentication scheme must be confirmed in the Meta submission portal before promising one-click OAuth connection.

## Available tools

| Tool | Classification | Purpose |
| --- | --- | --- |
| `autodark_get_overview` | Read | Counts connected social accounts, publication records, short links and tracked clicks. |
| `autodark_list_short_links` | Read | Lists the user's short links and click totals. |
| `autodark_get_link_performance` | Read | Reads one owned short link's status and click total. |
| `autodark_list_notifications` | Read | Reads recent publication status transitions recorded by AutoDark. |
| `autodark_create_short_link` | Write | Creates a short link for the user. |
| `autodark_set_short_link_status` | Write | Pauses or resumes an owned short link. |

All write tools are explicitly annotated as writes. The connector does not publish social posts, send messages, spend money, or change billing.

## Notifications

Publication status transitions are captured in `muse_connector_events` and exposed through `autodark_list_notifications`. This is a read/polling feed. It is not a push delivery channel into Muse/WhatsApp. Do not advertise instant WhatsApp alerts until Meta provides and approves a proactive event-delivery mechanism for this connector.

## Meta submission checklist

Before submitting at https://platform.muse.ai:

1. Deploy the updated Cloud Run image and verify `/health`.
2. Set `VITE_MUSE_CONNECTOR_URL` in the AutoDark app build to the public `/mcp` URL.
3. Run end-to-end tests using a dedicated Complete-plan test account.
4. Provide the company verification, privacy policy, terms, support contact, data-processing answers, endpoint/auth details, tool classifications, test credentials and demo requested by Meta.
5. Submit through the Muse Connector Platform and wait for review. Approval and discovery are not guaranteed.

## Important implementation boundaries

- No Edge Functions are required for this connector.
- Do not deploy the render worker without preserving its existing render bridge configuration.
- Do not add service-role credentials to Vite variables, client-side code, source control, logs, or Muse prompts.
- Meta's approval is separate from code completion. The current tools are intentionally limited to account summary, short links and publication-status history.
