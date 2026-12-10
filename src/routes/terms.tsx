import { createFileRoute, Link } from "@tanstack/react-router";
import { pageHead } from "@/lib/workspace";

export const Route = createFileRoute("/terms")({
  head: () => pageHead("Termos de Uso", "Condições de uso da plataforma AutoDark."),
  component: TermsPage,
});

function TermsPage() {
  return <main className="legal-page"><div className="legal-container">
    <Link to="/" className="legal-back">← Voltar à AutoDark</Link>
    <p className="legal-eyebrow">AUTODARK · CONDIÇÕES</p>
    <h1>Termos de Uso</h1>
    <p className="legal-updated">Última atualização: 10 de dezembro de 2026</p>
    <p>Ao criar uma conta ou utilizar a AutoDark, você concorda com estes Termos. Se não concordar, não utilize a plataforma.</p>
    <h2>1. O serviço</h2>
    <p>A AutoDark oferece ferramentas para organizar vídeos, modelos visuais, canais sociais, legendas e programação de publicações. Recursos, limites e disponibilidade variam conforme o plano contratado e podem ser apresentados na plataforma.</p>
    <h2>2. Conta e segurança</h2>
    <p>Você deve fornecer informações verdadeiras, manter suas credenciais seguras e comunicar uso não autorizado da conta. Você é responsável pelas atividades realizadas por meio da sua conta.</p>
    <h2>3. Integrações de terceiros</h2>
    <p>Ao conectar Instagram ou outros serviços, você autoriza a AutoDark a executar somente as operações permitidas pelas permissões concedidas e solicitadas por você. O uso desses serviços também está sujeito aos termos e políticas dos respectivos provedores, incluindo a Meta. A AutoDark não controla disponibilidade, mudanças de API, decisões de análise ou interrupções de serviços de terceiros.</p>
    <h2>4. Conteúdo e responsabilidades</h2>
    <p>Você mantém a responsabilidade pelos vídeos, imagens, textos, músicas, marcas e demais materiais enviados ou publicados por meio da plataforma. Você declara possuir os direitos e autorizações necessários e concorda em não utilizar o serviço para violar leis, direitos de terceiros ou regras das plataformas conectadas.</p>
    <h2>5. Publicações e agendamentos</h2>
    <p>Agendamentos dependem da disponibilidade da AutoDark, da conexão autorizada, dos serviços externos e do cumprimento das regras da plataforma de destino. Não garantimos alcance, visualizações, crescimento, engajamento ou disponibilidade ininterrupta. Revise o conteúdo e as configurações antes de autorizar uma publicação.</p>
    <h2>6. Planos e pagamentos</h2>
    <p>Os recursos e limites de cada plano são informados na página de preços. Pagamentos e cobranças recorrentes são processados pela Cakto, conforme as condições exibidas no checkout. Cancelamentos, reembolsos e eventuais cobranças seguem as condições apresentadas no momento da contratação e a legislação aplicável.</p>
    <h2>7. Uso proibido</h2>
    <p>É proibido tentar acessar contas ou dados de terceiros sem autorização, interferir na segurança ou operação do serviço, distribuir malware, automatizar abusos, violar direitos autorais ou utilizar a plataforma para atividades ilícitas.</p>
    <h2>8. Disponibilidade e alterações</h2>
    <p>Podemos corrigir, atualizar, suspender ou descontinuar funcionalidades para manutenção, segurança, adequação legal ou mudanças de fornecedores. Quando possível, comunicaremos alterações relevantes.</p>
    <h2>9. Suspensão e encerramento</h2>
    <p>Podemos restringir ou encerrar contas em caso de violação destes Termos, risco à segurança, fraude ou exigência legal. Você pode deixar de utilizar o serviço e solicitar a exclusão de seus dados conforme a <Link to="/privacy">Política de Privacidade</Link>.</p>
    <h2>10. Limitação</h2>
    <p>Na extensão permitida pela legislação, a AutoDark não se responsabiliza por indisponibilidades, restrições ou alterações de serviços de terceiros, nem por conteúdos publicados pelo usuário ou consequências de uso em desacordo com estes Termos.</p>
    <h2>11. Contato</h2>
    <p>Para suporte ou questões relacionadas a estes Termos, escreva para <a href="mailto:instance.com@gmail.com">instance.com@gmail.com</a>.</p>
  </div></main>;
}
