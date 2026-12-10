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
