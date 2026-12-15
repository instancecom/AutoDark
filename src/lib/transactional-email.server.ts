import { render } from "@react-email/render";
import { TransactionalEmail, type TransactionalEmailKind } from "@/emails/transactional-email";
import React from "react";

type SendTransactionalEmailInput = {
  to: string;
  name?: string;
  kind: TransactionalEmailKind;
  planName?: string;
  idempotencyKey: string;
};

export async function sendTransactionalEmail(input: SendTransactionalEmailInput) {
  const apiKey = process.env["RESEND_API_KEY"];
  const from = process.env["EMAIL_FROM"];
  const appUrlValue = process.env["EMAIL_APP_URL"];
  if (!apiKey || !from || !appUrlValue) {
    console.warn("transactional_email_not_configured", { kind: input.kind });
    throw new Error("E-mail transacional não configurado: verifique RESEND_API_KEY, EMAIL_FROM e EMAIL_APP_URL.");
  }

  let appUrl: URL;
  try {
    appUrl = new URL(appUrlValue);
    if (appUrl.protocol !== "https:") throw new Error("HTTPS required");
  } catch {
    console.error("transactional_email_invalid_app_url");
    throw new Error("EMAIL_APP_URL inválida: informe uma URL HTTPS.");
  }

  const subjectByKind: Record<TransactionalEmailKind, string> = {
    welcome: "Boas-vindas à AutoDark",
    subscription_activated: "Seu plano AutoDark Complete está ativo",
    subscription_renewed: "Sua assinatura AutoDark foi renovada",
    payment_late: "Atenção: pagamento da AutoDark pendente",
    payment_failed: "Não foi possível confirmar seu pagamento",
    subscription_canceled: "Confirmação de cancelamento da AutoDark",
    subscription_paused: "Sua assinatura AutoDark foi pausada",
    subscription_resumed: "Sua assinatura AutoDark foi reativada",
    refund: "Atualização sobre seu reembolso AutoDark",
    chargeback: "Atualização importante sobre um pagamento AutoDark",
  };

  const html = await render(React.createElement(TransactionalEmail, {
    kind: input.kind, name: input.name, appUrl: appUrl.toString(), planName: input.planName,
  }));
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "Idempotency-Key": input.idempotencyKey,
    },
    body: JSON.stringify({
      from, to: [input.to], subject: subjectByKind[input.kind], html,
      text: subjectByKind[input.kind] + "\n\nAcesse sua conta AutoDark: " + appUrl.toString(),
    }),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) {
    const providerMessage = await response.text().catch(() => "unknown");
    console.error("transactional_email_provider_error", { status: response.status, kind: input.kind, message: providerMessage.slice(0, 500) });
    throw new Error(`Resend recusou o envio (${response.status}).`);
  }
  return { ok: true as const };
}
