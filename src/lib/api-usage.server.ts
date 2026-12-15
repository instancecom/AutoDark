import { supabaseAdmin } from "@/integrations/supabase/client.server";

export type ApiUsageReservation = {
  allowed: boolean;
  admin?: boolean;
  reservation_id?: string | null;
  limit?: number;
  used?: number;
  remaining?: number;
  reason?: string;
};

export async function reserveApiUsage(input: {
  userId: string;
  provider: "groq" | "higgsfield" | "resend";
  feature: string;
  quantity: number;
  unit: "tokens" | "seconds" | "recipients" | "requests";
  idempotencyKey?: string;
}) {
  const { data, error } = await supabaseAdmin.rpc("reserve_api_usage" as any, {
    p_user_id: input.userId,
    p_provider: input.provider,
    p_feature: input.feature,
    p_quantity: input.quantity,
    p_unit: input.unit,
    p_idempotency_key: input.idempotencyKey ?? crypto.randomUUID(),
  });
  if (error) throw new Error("Não foi possível validar seu limite de consumo.");
  return data as ApiUsageReservation;
}

export async function settleApiUsage(reservationId: string | null | undefined, actualQuantity: number) {
  if (!reservationId) return;
  const { error } = await supabaseAdmin.rpc("settle_api_usage" as any, {
    p_reservation_id: reservationId,
    p_actual_quantity: Math.max(0, actualQuantity),
  });
  if (error) throw new Error("O consumo foi realizado, mas não foi possível registrar a utilização. O limite reservado foi mantido por segurança.");
}

export async function releaseApiUsage(reservationId: string | null | undefined) {
  if (!reservationId) return;
  const { error } = await supabaseAdmin.rpc("release_api_usage" as any, { p_reservation_id: reservationId });
  if (error) console.error("api_usage_release_failed", { reservationId, error: error.message });
}

export function apiUsageLimitMessage(result: ApiUsageReservation) {
  if (result.reason === "platform_budget_reached") return "Este recurso está temporariamente indisponível. Tente novamente mais tarde.";
  if (result.reason === "usage_limit_not_configured") return "Este recurso está temporariamente indisponível. O limite ainda não foi configurado.";
  const remaining = Math.max(0, Number(result.remaining ?? 0));
  const limit = Number(result.limit ?? 0);
  return `Você atingiu o limite mensal deste recurso (${result.used ?? 0}/${limit}). Seu limite renova no próximo mês.`;
}
