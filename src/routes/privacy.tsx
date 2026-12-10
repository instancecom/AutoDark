import { createFileRoute, Link } from "@tanstack/react-router";
import { pageHead } from "@/lib/workspace";

export const Route = createFileRoute("/privacy")({
  head: () => pageHead("Política de Privacidade", "Saiba como a AutoDark trata e protege seus dados pessoais."),
  component: PrivacyPage,
});

function PrivacyPage() {
  return <main className="legal-page">
    <div className="legal-container">
      <Link to="/" className="legal-back">← Voltar à AutoDark</Link>
      <p className="legal-eyebrow">AUTODARK · PRIVACIDADE</p>
      <h1>Política de Privacidade</h1>
      <p className="legal-updated">Última atualização: 10 de dezembro de 2026</p>
      <p>Esta Política explica como a AutoDark trata dados pessoais quando você visita nosso site, cria uma conta ou utiliza os recursos da plataforma. A AutoDark é um serviço de organização de vídeos, canais e programação de conteúdo.</p>
      <h2>1. Dados que podemos tratar</h2>
      <ul>
        <li><b>Cadastro e conta:</b> nome, endereço de e-mail, identificador da conta e informações necessárias para autenticação.</li>
        <li><b>Uso da plataforma:</b> vídeos e arquivos enviados por você, nomes de arquivos, modelos visuais, legendas, hashtags, horários, histórico e configurações.</li>
        <li><b>Integração com Instagram/Meta:</b> identificadores de contas profissionais, nomes de usuário, identificadores comerciais, tokens de acesso e informações técnicas necessárias para conectar contas e publicar conteúdo autorizado.</li>
        <li><b>Assinatura:</b> informações de plano, status e identificadores de transação/assinatura recebidos da Cakto. Dados completos de cartão são tratados pelo provedor de pagamento, não armazenados pela AutoDark.</li>
        <li><b>Suporte e segurança:</b> mensagens enviadas ao suporte, registros técnicos e informações necessárias para prevenir fraude, diagnosticar falhas e proteger a plataforma.</li>
      </ul>
      <h2>2. Como usamos os dados</h2>
      <p>Usamos os dados para criar e manter sua conta, fornecer os recursos contratados, conectar e administrar canais autorizados, preparar e publicar conteúdos a seu pedido, processar assinaturas, prestar suporte, proteger o serviço e cumprir obrigações legais.</p>
      <h2>3. Instagram e serviços da Meta</h2>
      <p>Quando você conecta uma conta profissional, a autorização ocorre no ambiente da Meta. A AutoDark não solicita nem armazena sua senha do Facebook ou Instagram. Utilizamos os dados e permissões concedidos para identificar os canais autorizados, organizar o conteúdo e executar ações solicitadas por você, como a publicação de Reels.</p>
      <p>Você pode desconectar um canal nas configurações da AutoDark e também remover a autorização nas configurações da sua conta Meta. Ao desconectar, interrompemos o uso da autorização correspondente; dados e conteúdos criados por você na AutoDark podem permanecer na sua conta até que você solicite sua exclusão.</p>
      <h2>4. Inteligência artificial</h2>
      <p>Quando você utiliza recursos de inteligência artificial, os textos e instruções necessários à funcionalidade podem ser processados pelo provedor de IA integrado, atualmente Groq. Não envie dados pessoais sensíveis ou informações de terceiros sem autorização.</p>
      <h2>5. Compartilhamento e operadores</h2>
      <p>Podemos utilizar fornecedores para hospedagem, banco de dados, autenticação e armazenamento (Supabase/Lovable Cloud), processamento de pagamentos e assinaturas (Cakto), inteligência artificial (Groq) e integração de redes sociais (Meta). Esses fornecedores recebem apenas os dados necessários à prestação dos serviços, conforme suas respectivas funções e termos.</p>
      <p>Não vendemos dados pessoais. Podemos compartilhar informações quando necessário para cumprir a lei, responder a solicitações legítimas, proteger direitos ou prevenir fraude e incidentes de segurança.</p>
      <h2>6. Armazenamento e segurança</h2>
      <p>Adotamos controles técnicos e organizacionais destinados a proteger os dados, incluindo controle de acesso, políticas de acesso ao banco, proteção de credenciais e criptografia de tokens de integração. Nenhum sistema é totalmente livre de riscos. Mantemos os dados pelo tempo necessário às finalidades descritas, à prestação do serviço e ao cumprimento de obrigações legais.</p>
      <h2>7. Seus direitos e exclusão</h2>
      <p>Nos termos da legislação aplicável, incluindo a Lei Geral de Proteção de Dados (LGPD), você pode solicitar confirmação de tratamento, acesso, correção, informação sobre compartilhamento, portabilidade quando aplicável, anonimização, bloqueio ou eliminação de dados, observadas as hipóteses legais de retenção.</p>
      <p>Para solicitar a exclusão da conta e dos dados associados, envie uma mensagem para <a href="mailto:instance.com@gmail.com">instance.com@gmail.com</a> a partir do e-mail cadastrado, com o assunto “Solicitação de exclusão de dados”. Para remover somente a autorização do Instagram, use a opção de desconexão nas configurações. Também disponibilizamos instruções em <Link to="/data-deletion">Exclusão de dados</Link>.</p>
      <h2>8. Cookies e armazenamento local</h2>
      <p>A AutoDark utiliza armazenamento local e tecnologias essenciais para manter sua sessão autenticada, lembrar configurações necessárias e proteger o funcionamento da plataforma. Essas tecnologias são necessárias para fornecer o serviço solicitado.</p>
      <p>As categorias opcionais de análise e marketing ficam desativadas até que você autorize seu uso. Você pode aceitar, rejeitar ou personalizar essas categorias no aviso de cookies. Sua escolha fica salva neste navegador e pode ser alterada a qualquer momento pelo ícone de cookies exibido no site. No momento, a plataforma não carrega ferramentas próprias de analytics ou pixels de publicidade; se essas ferramentas forem adicionadas, deverão respeitar as preferências registradas.</p>
      <h2>9. Transferências internacionais</h2>
      <p>Alguns fornecedores podem processar dados em outros países. Quando isso ocorrer, adotaremos as medidas exigidas pela legislação aplicável para assegurar proteção adequada aos dados pessoais.</p>
      <h2>10. Crianças e adolescentes</h2>
      <p>A AutoDark não é direcionada a crianças. Se identificarmos tratamento inadequado de dados de crianças ou adolescentes, adotaremos medidas compatíveis com a legislação aplicável.</p>
      <h2>11. Alterações e contato</h2>
      <p>Esta Política pode ser atualizada para refletir mudanças no serviço ou na legislação. Dúvidas e solicitações sobre privacidade podem ser encaminhadas a <a href="mailto:instance.com@gmail.com">instance.com@gmail.com</a>.</p>
      <p className="legal-note">Esta política descreve o funcionamento previsto da plataforma e deve ser mantida atualizada conforme os fornecedores, fluxos e práticas efetivamente utilizados pela AutoDark.</p>
    </div>
  </main>;
}
