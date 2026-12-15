# Carteira de créditos de IA e controle de consumo

As migrations `0028_central_api_usage_control.sql` e `0029_ai_credit_wallet.sql` criam a medição de consumo, a carteira única de créditos, reservas, extrato e controles administrativos.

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

## Carteira e experiência do usuário

- Saldo mensal inicial: 1.000 créditos no Free e 10.000 no Complete; ambos editáveis pelo administrador.
- Custos internos iniciais: vídeo 20 créditos/segundo; personagem 100 créditos/operação; roteiro e variação 1 crédito/1.000 tokens; chatbot 0,2 crédito/1.000 tokens; campanha de e-mail 0,1 crédito/destinatário.
- O usuário consulta saldo e extrato em Dashboard → Créditos de IA e vê o saldo no cabeçalho durante a navegação.
- As telas de geração exibem o custo estimado antes da execução. Os custos internos não revelam valores pagos aos provedores.
- A reserva desconta créditos antes da chamada externa; a liquidação ajusta pelo uso real e falhas confirmadas estornam a reserva.
- Upgrade/downgrade de plano sincroniza a carteira com a nova franquia do mês.

## Painel administrativo

Na área **Organização → Meu plano**, a conta administradora vê:
- consumo e custo estimado do mês;
- consumo por provedor e recurso;
- limites mensais por plano e créditos por unidade de recurso, com edição;
- franquia mensal de créditos do Free e Complete, com edição;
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

Aplicar as migrations `0028_central_api_usage_control.sql` e `0029_ai_credit_wallet.sql`, nesta ordem, no banco Lovable Cloud/Supabase antes de publicar a versão do aplicativo. Não exige novas chaves de API. A implantação da migration e das Edge Functions não é realizada por este commit; precisa ser aplicada no ambiente conectado.
