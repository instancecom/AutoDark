# Controle central de consumo de APIs

A migration `0028_central_api_usage_control.sql` cria cotas mensais, reservas, histórico de consumo e configuração de custos/orçamentos.

## Recursos monitorados

| Provedor | Recurso | Unidade |
| --- | --- | --- |
| Higgsfield | Geração de personagens | solicitações |
| Higgsfield | Geração de vídeos | segundos |
| Groq | Roteiros de influenciadores | tokens |
| Groq | Variações de legendas | tokens |
| Groq | Respostas de chatbots | tokens |
| Resend | Campanhas de e-mail marketing | destinatários |

E-mails transacionais enviados pela própria AutoDark não entram nas cotas dos usuários.

## Limites iniciais

| Recurso | Free | Completo |
| --- | ---: | ---: |
| Personagens Higgsfield | 10 solicitações/mês* | 50 solicitações/mês* |
| Vídeos Higgsfield | 5 segundos/mês | 15 segundos/mês |
| Roteiros Groq | 10.000 tokens/mês | 100.000 tokens/mês |
| Variações Groq | indisponível | 100.000 tokens/mês |
| Chatbot Groq | 30.000 tokens/mês | 300.000 tokens/mês |
| E-mail marketing Resend | 500 destinatários/mês | 5.000 destinatários/mês |

* A regra já existente de personagens continua mais restritiva (1 no Free e 5 no Completo). O limite central também registra as chamadas e protege o orçamento.

Os valores são iniciais e editáveis no painel administrativo. Os limites de vídeos preservam a regra existente de 5/15 segundos.

## Painel administrativo

Na área **Organização → Meu plano**, a conta administradora vê:
- consumo e custo estimado do mês;
- consumo por provedor e recurso;
- limites mensais por plano, com edição;
- custo unitário e orçamento mensal por recurso, com edição;
- atividade recente por usuário.

O custo deve ser informado em reais por 1.000 tokens para Groq e por unidade (segundo, solicitação ou destinatário) para os demais serviços. O orçamento mensal igual a zero significa que o teto global daquele recurso está desativado. O painel exibe alertas visuais em 70%, 85% e 100%. Configure os custos reais dos provedores antes de confiar no cálculo financeiro ou no bloqueio global de orçamento.

## Segurança e contabilização

- A autorização ocorre no backend, nunca apenas na interface.
- A reserva é criada antes da chamada externa e contabilizada pelo consumo retornado pelo provedor.
- Chamadas com falha HTTP liberam a reserva; falhas de rede ambíguas mantêm a reserva por segurança.
- Campanhas Resend contam apenas destinatários aceitos pelo provedor.
- As cotas são isoladas por usuário e mês; o orçamento configurado é global por provedor/recurso.
- O bypass administrativo não ignora o orçamento global e o consumo do administrador também é registrado.

## Implantação

Aplicar a migration `0028_central_api_usage_control.sql` no banco Lovable Cloud/Supabase antes de publicar a versão do aplicativo. Não exige novas chaves de API. A implantação da migration e das Edge Functions não é realizada por este commit; precisa ser aplicada no ambiente conectado.
