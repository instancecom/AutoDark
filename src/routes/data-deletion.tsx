import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { pageHead } from "@/lib/workspace";

export const Route = createFileRoute("/data-deletion")({
  head: () => pageHead("Exclusão de Dados", "Saiba como solicitar a exclusão dos seus dados da AutoDark."),
  component: DataDeletionPage,
});

function DataDeletionPage() {
  const [code, setCode] = useState<string | null>(null);
  useEffect(() => { setCode(new URLSearchParams(window.location.search).get("code")); }, []);
  return <main className="legal-page"><div className="legal-container">
    <Link to="/" className="legal-back">← Voltar à AutoDark</Link>
    <p className="legal-eyebrow">AUTODARK · SEUS DADOS</p>
    <h1>Exclusão de dados</h1>
    {code ? <p className="legal-note">Recebemos a solicitação de exclusão vinculada ao código de confirmação <b>{code}</b>. Se precisar de informações sobre o andamento, entre em contato pelo e-mail abaixo.</p> : null}
    <p>Você pode solicitar a exclusão dos dados pessoais associados à sua conta AutoDark a qualquer momento, observadas as obrigações legais de retenção.</p>
    <h2>Como solicitar</h2>
    <ol>
      <li>Envie um e-mail para <a href="mailto:instance.com@gmail.com?subject=Solicita%C3%A7%C3%A3o%20de%20exclus%C3%A3o%20de%20dados">instance.com@gmail.com</a> usando o endereço associado à sua conta.</li>
      <li>Use o assunto “Solicitação de exclusão de dados”.</li>
      <li>Informe se deseja excluir toda a conta AutoDark ou apenas dados relacionados à integração com Instagram.</li>
      <li>Após confirmar a titularidade, nossa equipe orientará e processará a solicitação.</li>
    </ol>
    <h2>Desconectar o Instagram</h2>
    <p>Para interromper a integração sem excluir sua conta AutoDark, acesse Configurações → Contas sociais → Desconectar. Você também pode remover a AutoDark das integrações autorizadas nas configurações da Meta.</p>
    <h2>O que acontece com os dados</h2>
    <p>Quando a exclusão integral for confirmada, removeremos os dados associados à conta que não precisem ser mantidos por obrigação legal. Registros fiscais, de segurança ou transacionais poderão ser conservados pelo prazo exigido em lei. A exclusão de dados mantidos diretamente pela Meta ou por outros provedores deve também ser solicitada ao respectivo provedor.</p>
    <p>Para dúvidas, escreva para <a href="mailto:instance.com@gmail.com">instance.com@gmail.com</a>. Consulte também nossa <Link to="/privacy">Política de Privacidade</Link>.</p>
  </div></main>;
}
