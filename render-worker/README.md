# AutoDark Render Worker

Worker isolado para processar jobs de renderização fora do servidor web do Lovable.

## Estado atual

- Renderização de imagens PNG com Sharp.
- Lê jobs `queued` com `media_kind = 'image'` na tabela `public.render_jobs`.
- Confere se a mídia de origem pertence ao usuário e se o caminho corresponde ao registro em `public.videos`.
- Compõe textos, formas, molduras e logos enviados como Data URL no JSON do projeto.
- Salva o resultado em `autodark-media/renders/{user_id}/{job_id}.png`.
- Até 3 tentativas por job.
- Vídeo/FFmpeg ainda não está habilitado nesta primeira etapa.

## 1. Aplicar a migration

No Lovable Cloud, abra o SQL Editor e execute o conteúdo de:

`supabase/migrations/0009_render_jobs.sql`

A tabela usa RLS: o usuário autenticado pode criar e consultar apenas seus próprios jobs. A atualização de status fica reservada ao worker com service role.

## 2. Configurar o worker

Faça deploy da pasta `render-worker` como serviço de container (por exemplo, Google Cloud Run). Configure estas variáveis no serviço:

- `SUPABASE_URL`: URL do projeto Supabase/Lovable Cloud.
- `SUPABASE_SERVICE_ROLE_KEY`: chave service role do projeto. Configure somente como secret do serviço; nunca no frontend ou no repositório.
- `RENDER_WORKER_SECRET`: segredo aleatório forte para proteger o endpoint interno `POST /internal/wake`.
- `RENDER_POLL_MS` (opcional): intervalo de consulta da fila, padrão 5000 ms.

O endpoint `GET /health` informa se o worker inicializou com acesso ao Supabase. O endpoint interno aceita somente Bearer token igual a `RENDER_WORKER_SECRET`.

## 3. Formato de um job de imagem

O cliente autenticado deve inserir em `render_jobs` um registro com:

- `user_id`: usuário autenticado.
- `video_id`: ID do registro de mídia na tabela `videos`.
- `source_bucket` e `output_bucket`: `autodark-media`.
- `source_path`: mesmo caminho armazenado em `videos.path`.
- `media_kind`: `image`.
- `platform` e `format`: destino e formato selecionados no Studio.
- `design`: JSON completo do `PublicationDesign` salvo pelo editor.

O worker consulta a fila automaticamente. O endpoint `/internal/wake` é opcional para antecipar uma consulta.

## Segurança e operação

- Não exponha a service role key no navegador.
- Não torne o bucket público para fazer a renderização.
- O worker valida vínculo entre usuário, registro de mídia e caminho de origem antes de baixar o arquivo.
- Configure o serviço com acesso privado e limite de instâncias conforme a capacidade desejada.
- Configure alertas/logs do Cloud Run e monitore jobs em `processing` que não finalizem.
- Antes de produção, adicionar recuperação de jobs interrompidos, limites de tamanho/duração e testes automatizados de composição.

## Próxima etapa

Integrar a criação do job ao fluxo de revisão do AutoDark, exibir status/preview do arquivo renderizado e só então conectar o worker FFmpeg para vídeos.
