import {
  Body, Button, Container, Head, Heading, Hr, Html, Img, Preview, Section, Text,
} from "@react-email/components";
import * as React from "react";

export type TransactionalEmailKind =
  | "welcome" | "subscription_activated" | "subscription_renewed"
  | "payment_late" | "subscription_canceled" | "subscription_paused"
  | "subscription_resumed" | "refund" | "payment_failed" | "chargeback";

export type TransactionalEmailProps = {
  kind: TransactionalEmailKind;
  name?: string;
  appUrl: string;
  planName?: string;
};

const content: Record<TransactionalEmailKind, { preview: string; title: string; message: string; detail: string; cta: string }> = {
  welcome: { preview: "Sua jornada com a AutoDark começa agora.", title: "Boas-vindas à AutoDark", message: "Sua conta está pronta. Agora você pode organizar sua rotina de conteúdo em um só lugar.", detail: "Acesse seu workspace e conheça as ferramentas disponíveis no seu plano.", cta: "Acessar minha conta" },
  subscription_activated: { preview: "Seu plano AutoDark Complete está ativo.", title: "Seu plano está ativo!", message: "Pagamento confirmado. Seu acesso ao AutoDark Complete foi liberado.", detail: "Aproveite os recursos disponíveis para planejar, produzir e gerenciar seu conteúdo.", cta: "Explorar a AutoDark" },
  subscription_renewed: { preview: "Sua assinatura foi renovada com sucesso.", title: "Assinatura renovada", message: "Sua renovação foi confirmada e seu acesso continua ativo.", detail: "Obrigado por continuar com a AutoDark.", cta: "Acessar minha conta" },
  payment_late: { preview: "Existe uma pendência no pagamento da sua assinatura.", title: "Precisamos da sua atenção", message: "Não conseguimos confirmar o pagamento da sua assinatura.", detail: "Verifique sua forma de pagamento para evitar interrupções no acesso.", cta: "Ver minha assinatura" },
  payment_failed: { preview: "Não foi possível confirmar seu pagamento.", title: "Pagamento não confirmado", message: "A operadora informou que o pagamento não foi aprovado.", detail: "Confira os dados de pagamento ou tente novamente pelo painel da sua assinatura.", cta: "Ver minha assinatura" },
  subscription_canceled: { preview: "Sua assinatura foi cancelada.", title: "Assinatura cancelada", message: "Confirmamos o cancelamento da sua assinatura AutoDark Complete.", detail: "Seu plano e os acessos seguem as condições e a data informadas no gerenciamento da assinatura.", cta: "Acessar minha conta" },
  subscription_paused: { preview: "Sua assinatura foi pausada.", title: "Assinatura pausada", message: "Sua assinatura foi pausada conforme solicitado ou informado pelo provedor.", detail: "Você pode consultar a situação atual no painel da sua conta.", cta: "Ver minha conta" },
  subscription_resumed: { preview: "Sua assinatura foi retomada.", title: "Que bom ter você de volta!", message: "Sua assinatura foi reativada e seu acesso está novamente disponível.", detail: "Continue de onde parou no seu workspace.", cta: "Acessar minha conta" },
  refund: { preview: "Seu reembolso foi registrado.", title: "Reembolso confirmado", message: "Recebemos a confirmação do reembolso da sua compra.", detail: "O prazo para o valor aparecer depende do meio de pagamento e da instituição financeira.", cta: "Acessar minha conta" },
  chargeback: { preview: "Identificamos uma contestação de pagamento.", title: "Contestação de pagamento", message: "O provedor informou uma contestação relacionada à sua assinatura AutoDark.", detail: "Seu acesso pode ter sido alterado. Entre em contato com nosso suporte caso precise de ajuda.", cta: "Acessar minha conta" },
};

export function TransactionalEmail({ kind, name, appUrl, planName = "AutoDark Complete" }: TransactionalEmailProps) {
  const item = content[kind];
  const firstName = name?.trim().split(/\s+/)[0];
  return (
    <Html lang="pt-BR">
      <Head />
      <Preview>{item.preview}</Preview>
      <Body style={{ margin: 0, backgroundColor: "#f5f6fa", color: "#202033", fontFamily: "Arial, Helvetica, sans-serif" }}>
        <Container style={{ maxWidth: "560px", margin: "32px auto", padding: "0 16px" }}>
          <Section style={{ backgroundColor: "#ffffff", border: "1px solid #e8e8f0", borderRadius: "12px", padding: "28px 32px" }}>
            <Section style={{ marginBottom: "28px" }}>
              <Img src={new URL("/autodark-logo.svg", appUrl).toString()} alt="AutoDark" width="132" style={{ display: "block", height: "auto" }} />
            </Section>
            <Text style={{ color: "#77758c", fontSize: "12px", letterSpacing: "1.2px", fontWeight: 700, margin: "0 0 10px" }}>AUTODARK · CONTA E ASSINATURA</Text>
            <Heading as="h1" style={{ color: "#242139", fontSize: "26px", lineHeight: "1.25", letterSpacing: "-0.6px", margin: "0 0 18px" }}>{item.title}</Heading>
            <Text style={{ color: "#4e4c61", fontSize: "15px", lineHeight: "1.7", margin: "0 0 14px" }}>{firstName ? `Olá, ${firstName}!` : "Olá!"}</Text>
            <Text style={{ color: "#4e4c61", fontSize: "15px", lineHeight: "1.7", margin: "0 0 14px" }}>{item.message}</Text>
            <Section style={{ backgroundColor: "#f6f3ff", border: "1px solid #e9e1ff", borderRadius: "9px", padding: "16px 18px", margin: "22px 0" }}>
              <Text style={{ color: "#5e3bc4", fontSize: "13px", fontWeight: 700, margin: "0 0 6px" }}>{planName}</Text>
              <Text style={{ color: "#555168", fontSize: "13px", lineHeight: "1.6", margin: 0 }}>{item.detail}</Text>
            </Section>
            <Button href={appUrl} style={{ backgroundColor: "#7047eb", borderRadius: "7px", color: "#ffffff", display: "inline-block", fontSize: "14px", fontWeight: 700, padding: "13px 20px", textDecoration: "none" }}>{item.cta}</Button>
            <Hr style={{ borderColor: "#ecebf2", margin: "28px 0 18px" }} />
            <Text style={{ color: "#858397", fontSize: "12px", lineHeight: "1.6", margin: 0 }}>Esta é uma mensagem automática sobre sua conta AutoDark. Se precisar de ajuda, responda a este e-mail ou fale com nosso suporte.</Text>
            <Text style={{ color: "#a09eae", fontSize: "11px", margin: "16px 0 0" }}>AutoDark by Instance</Text>
          </Section>
        </Container>
      </Body>
    </Html>
  );
}
