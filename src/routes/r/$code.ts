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
          const destination = variant === "b" ? String(link.variant_b_url) : link.destination_url;
          const { error: trackingError } = await supabaseAdmin.rpc("record_short_link_click" as any, {
            p_link_id: link.id, p_variant: variant, p_device_type: device_type,
            p_referrer: request.headers.get("referer")?.slice(0, 500) ?? null,
          });
          if (trackingError) console.error("short_link_tracking_failed", trackingError);
          return Response.redirect(destination, 302);
        } catch {
          return new Response("Não foi possível abrir este link.", { status: 503 });
        }
      },
    },
  },
});
