import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/r/$code")({
  server: {
    handlers: {
      GET: async ({ params, request }) => {
        const code = params.code;
        if (!/^[a-zA-Z0-9_-]{3,40}$/.test(code)) return new Response("Link inválido.", { status: 404 });
        try {
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { data: link, error } = await supabaseAdmin.from("short_links" as any)
            .select("id,destination_url,variant_b_url,is_active").eq("code", code).maybeSingle();
          if (error || !link || !link.is_active) return new Response("Este link não está disponível.", { status: 404 });
          const userAgent = request.headers.get("user-agent") ?? "";
          const device_type = /tablet|ipad/i.test(userAgent) ? "tablet" : /mobile|android|iphone/i.test(userAgent) ? "mobile" : userAgent ? "desktop" : "other";
          const variant = link.variant_b_url && Math.random() < 0.5 ? "b" : "a";
          const destination = variant === "b" ? link.variant_b_url : link.destination_url;
          await supabaseAdmin.from("short_link_clicks" as any).insert({
            short_link_id: link.id, variant, device_type,
            referrer: request.headers.get("referer")?.slice(0, 500) ?? null,
          });
          await supabaseAdmin.from("short_links" as any).update({
            clicks_count: (link as any).clicks_count ? (link as any).clicks_count + 1 : undefined,
            last_clicked_at: new Date().toISOString(),
          }).eq("id", link.id);
          return Response.redirect(destination, 302);
        } catch {
          return new Response("Não foi possível abrir este link.", { status: 503 });
        }
      },
    },
  },
});
