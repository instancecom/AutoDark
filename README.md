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
