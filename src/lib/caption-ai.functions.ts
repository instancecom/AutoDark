import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { apiUsageLimitMessage, releaseApiUsage, reserveApiUsage, settleApiUsage } from "@/lib/api-usage.server";

const inputSchema = z.object({
  caption: z.string().trim().min(1).max(4000),
  count: z.number().int().min(1).max(30),
  videoNames: z.array(z.string().max(180)).max(30),
});

export const generateCaptionVariations = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(inputSchema)
  .handler(async ({ context, data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: profile } = await supabaseAdmin.from("profiles" as any).select("plan, subscription_status").eq("id", context.userId).maybeSingle();
    if (profile?.plan !== "complete" || !["active", "trialing"].includes(profile.subscription_status ?? "")) {
      return { variations: null, error: "A geração de variações com IA está disponível no plano Completo." };
    }
    const apiKey = process.env["GROQ_API_KEY"];
    if (!apiKey) {
      return { variations: null, error: "A chave GROQ_API_KEY ainda não foi configurada no ambiente do servidor." };
    }

    const model = process.env["GROQ_MODEL"] || "llama-3.3-70b-versatile";
    const videoList = data.videoNames
      .map((name, index) => `${index + 1}. ${name || `Vídeo ${index + 1}`}`)
      .join("\n");

    const maxTokens = Math.min(6000, data.count * 180);
    const reservedTokens = maxTokens + Math.ceil((data.caption.length + videoList.length + 2000) / 3.5);\n    const reservation = await reserveApiUsage({ userId: context.userId, provider: "groq", feature: "caption_variations", quantity: reservedTokens, unit: "tokens" });
    if (!reservation.allowed) return { variations: null, error: apiUsageLimitMessage(reservation) };

    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        temperature: 0.85,
        max_tokens: maxTokens,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content: [
              "Você é um redator especializado em legendas para vídeos curtos e canais dark.",
              "Crie variações naturais da legenda-base, mantendo o mesmo tema, contexto, fatos, intenção e tom.",
              "Cada variação deve ter redação própria, sem apenas trocar sinônimos.",
              "Não invente fatos, promessas, estatísticas, fontes ou detalhes ausentes no texto original.",
              "Não mude o sentido, não acrescente hashtags e não inclua comentários sobre o processo.",
              "Responda exclusivamente em JSON válido no formato {\"variations\":[\"...\"]}, com exatamente a quantidade solicitada e na ordem dos vídeos.",
            ].join(" "),
          },
          {
            role: "user",
            content: `Gere exatamente ${data.count} variações desta legenda.\n\nLEGENDA-BASE:\n${data.caption}\n\nVÍDEOS NA ORDEM:\n${videoList}\n\nRetorne um objeto JSON com a propriedade variations contendo uma string por vídeo.`,
          },
        ],
      }),
      signal: AbortSignal.timeout(45000),
    });

    if (!response.ok) {
      await releaseApiUsage(reservation.reservation_id);
      if (response.status === 401 || response.status === 403) {
        return { variations: null, error: "A Groq recusou a chave configurada. Confira GROQ_API_KEY." };
      }
      if (response.status === 429) {
        return { variations: null, error: "Limite de uso da Groq atingido. Aguarde um pouco e tente novamente." };
      }
      console.error("caption_variation_failed", { status: response.status });
      return { variations: null, error: "Não foi possível gerar as variações agora. Tente novamente." };
    }

    const payload: unknown = await response.json();
    const actualTokens = Number((payload as { usage?: { total_tokens?: number } })?.usage?.total_tokens ?? maxTokens);
    await settleApiUsage(reservation.reservation_id, actualTokens);
    const responseSchema = z.object({
      choices: z.array(z.object({
        message: z.object({ content: z.string().nullable() }),
      })).min(1),
    });
    const parsedResponse = responseSchema.safeParse(payload);
    if (!parsedResponse.success) {
      return { variations: null, error: "A resposta da IA veio em um formato inesperado. Tente novamente." };
    }

    const raw = parsedResponse.data.choices[0]?.message.content;
    if (!raw) return { variations: null, error: "A IA não retornou legendas. Tente novamente." };

    try {
      const json = JSON.parse(raw) as { variations?: unknown };
      const result = z.object({
        variations: z.array(z.string().trim().min(1).max(4000)),
      }).safeParse(json);
      if (!result.success || result.data.variations.length !== data.count) {
        return { variations: null, error: "A IA não gerou a quantidade esperada de variações. Tente novamente." };
      }
      return { variations: result.data.variations, error: null };
    } catch {
      return { variations: null, error: "Não foi possível interpretar as legendas geradas. Tente novamente." };
    }
  });
