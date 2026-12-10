# AutoDark

Plataforma para organizar bibliotecas de vídeos, modelos visuais e programação de publicações.

## Requisitos

- Node.js
- npm

## Desenvolvimento local

```sh
git clone <repository-url>
cd AutoDark
npm install
npm run dev
```

## Scripts

- `npm run dev`: inicia o ambiente de desenvolvimento.
- `npm run build`: gera a versão de produção.
- `npm run lint`: executa a análise estática.
- `npm test`: executa os testes.

## IA para variações de legendas

A geração de variações usa a API da Groq exclusivamente no servidor. Configure a variável de ambiente secreta no ambiente de hospedagem:

- `GROQ_API_KEY`: chave da API da Groq (obrigatória).
- `GROQ_MODEL`: modelo compatível com a API de chat completions da Groq (opcional; padrão: `llama-3.3-70b-versatile`).

Não coloque a chave em arquivos versionados, variáveis com prefixo `VITE_` ou código do navegador. Após cadastrar a variável, reinicie ou faça novo deploy da aplicação para que o servidor a reconheça.

## Múltiplas contas Instagram

A migration `drizzle/migrations/0005_multi_instagram_channels.sql` adiciona conexões Meta independentes e canais Instagram separados. Aplique as migrations pendentes no banco Supabase antes de usar o seletor de canais. A migration preserva a autorização e os conteúdos da conexão anterior, vinculando os dados existentes ao primeiro canal Instagram conectado.

Cada autorização Meta é armazenada separadamente e pode conter uma ou mais contas profissionais do Instagram. Para adicionar contas vinculadas a logins Meta/Facebook diferentes, use **Configurações → Adicionar conta Instagram** e conclua cada autorização separadamente. A AutoDark não solicita nem armazena senhas da Meta.

Os tokens permanecem criptografados no servidor. Mantenha `SOCIAL_TOKEN_ENCRYPTION_KEY` estável: não a troque durante a migração, pois ela é necessária para descriptografar a autorização já existente.


## Planos e integração Cakto

A migration `drizzle/migrations/0006_cakto_subscriptions.sql` adiciona os dados de assinatura, sessões de checkout, deduplicação de webhooks e limites do Free/Completo. Aplique a migration no Supabase antes de habilitar a contratação.

Configure no ambiente de servidor (Lovable Cloud Secrets):
- `CAKTO_CHECKOUT_URL`: link da oferta recorrente do produto Completo (checkout `https://pay.cakto.com.br/...`).
- `CAKTO_PRODUCT_ID`: ID do produto de assinatura na Cakto.
- `CAKTO_WEBHOOK_SECRET`: segredo do webhook criado no painel Cakto.
- `CAKTO_CLIENT_ID` e `CAKTO_CLIENT_SECRET`: credenciais de API com os escopos `read`, `write` e `subscriptions`, usadas para solicitar o cancelamento pelo painel da AutoDark.

O produto na Cakto deve ser do tipo assinatura, com cobrança mensal de R$ 29,90. Para gerar as credenciais, acesse Integrações → Cakto API e marque os escopos de leitura/escrita e `subscriptions`. Configure o webhook para enviar os eventos `purchase_approved`, `subscription_renewed`, `subscription_renewal_refused`, `subscription_late`, `subscription_late_recovered`, `subscription_paused`, `subscription_resumed`, `subscription_canceled`, `refund` e `chargeback` para `https://SEU-DOMINIO/api/public/cakto/webhook`. A aplicação valida a assinatura HMAC e o segredo do payload antes de processar eventos.

O checkout é iniciado por usuário autenticado com um identificador opaco no parâmetro `callback`; a liberação do plano acontece exclusivamente pelo webhook, nunca pelo redirect do navegador. A URL do checkout e as credenciais ficam no servidor. Não coloque segredos no frontend nem no Git.

Limites implementados no banco: Free — 1 canal Instagram, 20 vídeos por canal, 1 modelo visual por canal e 3 horários semanais por canal; Completo ativo — 5 canais, 500 vídeos por canal, modelos e horários sem limite artificial. A publicação automática e as variações de legendas por IA são reservadas ao Completo ativo.
