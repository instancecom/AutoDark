# AutoDark Render Worker

Worker isolado para processar renderizações fora do servidor web do Lovable Cloud.

## Estado atual

- Renderização de imagens PNG com Sharp.
- Busca jobs de imagem na tabela `public.render_jobs` por uma Edge Function privada.
- O worker não recebe credenciais de banco, service role ou acesso direto ao Storage.
- A função intermediária valida a mídia, gera URL temporária de leitura e grava o resultado no bucket privado `autodark-media`.
- Até 3 tentativas por job e recuperação de jobs interrompidos.
- Vídeo/FFmpeg ainda não está habilitado nesta etapa.

## 1. Migration

No Lovable Cloud, execute o conteúdo de `supabase/migrations/0009_render_jobs.sql` no SQL Editor, caso ainda não tenha sido aplicado.

## 2. Publicar a função intermediária no Lovable Cloud

A função está em:

`supabase/functions/render-worker-bridge/index.ts`

O arquivo `supabase/config.toml` desativa a validação JWT automática somente para essa função. A própria função exige o segredo `RENDER_WORKER_SECRET` em todas as chamadas.

No painel Lovable, em **Secrets**, crie `RENDER_WORKER_SECRET` com um valor aleatório forte. Use exatamente o mesmo valor no Secret Manager do Google Cloud Run. Não compartilhe esse valor nem o coloque no GitHub.

A função usa as variáveis internas `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY) do ambiente de execução de Edge Functions; essas credenciais nunca são enviadas ao navegador nem ao worker. Se o ambiente Lovable não fornecer essas variáveis, a função retorna erro 503 sem expor credenciais.

Depois do sincronismo do GitHub, peça ao Lovable para publicar a Edge Function `render-worker-bridge` a partir do código atualizado. O sincronismo do repositório, por si só, não publica a função. Não solicite alterações adicionais no código.

## 3. Configurar o Cloud Run

Implante a pasta `render-worker` usando `render-worker/Dockerfile`. Configure:

- `RENDER_BRIDGE_URL`: URL da função, no formato `https://c--c9c7d429-2d71-4435-9b5d-360798e8cc83-prod.lovable.cloud/functions/v1/render-worker-bridge` (URL de backend deste projeto).
- `RENDER_WORKER_SECRET`: o mesmo segredo cadastrado em Lovable Cloud Secrets.
- `RENDER_POLL_MS`: `5000`.

Não configure `SUPABASE_URL` nem `SUPABASE_SERVICE_ROLE_KEY` no Cloud Run.

O endpoint `GET /health` mostra se a URL da ponte e o segredo foram configurados. `POST /internal/wake` exige Bearer secret.

## 4. Segurança

- O bucket `autodark-media` permanece privado.
- O worker só recebe URL temporária de leitura para um job validado.
- A função só aceita chamadas com o segredo compartilhado.
- A função valida o usuário, o registro da mídia, o caminho e o tipo de arquivo.
- O upload final é feito pela função no Storage, com service role mantida no ambiente Lovable.
- O corpo de saída é limitado a 25 MB.
- Jobs interrompidos há mais de 20 minutos são recuperados; cada job tem no máximo três tentativas.

## 5. Limitações

- Somente renderização de imagens nesta etapa.
- Vídeo/FFmpeg ainda não está implementado.
- O editor ainda armazena algumas imagens incorporadas como Data URLs no JSON; a migração de assets para Storage é uma melhoria posterior.

