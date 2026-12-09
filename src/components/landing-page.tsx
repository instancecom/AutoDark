import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  CalendarClock,
  Check,
  Clapperboard,
  Instagram,
  Layers3,
  Play,
  Sparkles,
  Zap,
} from "lucide-react";
import { Brand } from "@/components/workspace-shell";

const features = [
  {
    icon: Clapperboard,
    number: "01",
    title: "Seus vídeos em um só lugar",
    description:
      "Organize seus arquivos, acompanhe o que está na fila e saiba o que ainda precisa ser preparado.",
  },
  {
    icon: Layers3,
    number: "02",
    title: "Uma identidade visual consistente",
    description:
      "Crie e reutilize modelos visuais para manter seus conteúdos alinhados com a sua marca.",
  },
  {
    icon: CalendarClock,
    number: "03",
    title: "Publicações no seu ritmo",
    description:
      "Monte sua programação semanal e visualize os próximos conteúdos antes de irem ao ar.",
  },
];

const steps = [
  ["Organize", "Adicione seus vídeos à biblioteca e monte sua fila."],
  ["Personalize", "Prepare seus modelos visuais para dar unidade ao conteúdo."],
  ["Programe", "Defina os horários e acompanhe suas próximas publicações."],
];

export function LandingPage() {
  return (
    <div className="marketing-page">
      <header className="marketing-header">
        <Link to="/" aria-label="AutoDark início">
          <Brand />
        </Link>
        <nav className="marketing-nav" aria-label="Navegação principal">
          <a href="#como-funciona">Como funciona</a>
          <a href="#recursos">Recursos</a>
        </nav>
        <div className="marketing-actions">
          <Link to="/auth" className="marketing-login">
            Entrar
          </Link>
          <Link to="/auth" className="marketing-button marketing-button-small">
            Começar agora <ArrowRight size={16} />
          </Link>
        </div>
      </header>

      <main>
        <section className="marketing-hero">
          <div className="marketing-hero-copy">
            <div className="marketing-kicker">
              <span className="marketing-kicker-dot" />
              SEU CONTEÚDO, EM FLUXO
            </div>
            <h1>
              Menos tempo organizando.
              <span> Mais tempo criando.</span>
            </h1>
            <p className="marketing-lead">
              A AutoDark reúne seus vídeos, modelos visuais e programação de
              publicações em um só espaço. Sua rotina de conteúdo fica mais
              simples de acompanhar.
            </p>
            <div className="marketing-hero-actions">
              <Link to="/auth" className="marketing-button">
                Começar agora <ArrowRight size={17} />
              </Link>
              <a href="#como-funciona" className="marketing-text-link">
                Conhecer a plataforma <Play size={14} />
              </a>
            </div>
            <div className="marketing-proofline">
              <span><Check size={14} /> Biblioteca de vídeos</span>
              <span><Check size={14} /> Modelos reutilizáveis</span>
              <span><Check size={14} /> Agenda de conteúdo</span>
            </div>
          </div>

          <div className="marketing-visual" aria-label="Prévia ilustrativa da plataforma AutoDark">
            <div className="marketing-glow" />
            <div className="marketing-window">
              <div className="marketing-window-top">
                <div className="marketing-window-brand"><span><Zap size={13} fill="currentColor" /></span> AutoDark</div>
                <div className="marketing-window-dots"><i /><i /><i /></div>
              </div>
              <div className="marketing-window-body">
                <div className="marketing-preview-heading">
                  <div><small>SEU ESPAÇO DE CRIAÇÃO</small><strong>Visão geral</strong></div>
                  <span className="marketing-live"><b /> Workspace</span>
                </div>
                <div className="marketing-stats">
                  <div><small>NA SUA FILA</small><strong>08</strong><span>vídeos</span></div>
                  <div><small>PRÓXIMA ETAPA</small><strong>Agenda</strong><span>organize seus horários</span></div>
                  <div><small>CANAL</small><strong className="marketing-instagram"><Instagram size={15} /> Instagram</strong><span>Reels</span></div>
                </div>
                <div className="marketing-preview-section">
                  <div className="marketing-preview-title"><strong>Conteúdos da sua fila</strong><span>Ver biblioteca <ArrowRight size={12} /></span></div>
                  <div className="marketing-video-row">
                    <div className="marketing-video-card"><div className="marketing-video-art art-one"><Play size={19} fill="currentColor" /></div><b>Vídeo 01</b><small>Pronto para programar</small></div>
                    <div className="marketing-video-card"><div className="marketing-video-art art-two"><Play size={19} fill="currentColor" /></div><b>Vídeo 02</b><small>Na sua biblioteca</small></div>
                    <div className="marketing-video-card marketing-video-third"><div className="marketing-video-art art-three"><Play size={19} fill="currentColor" /></div><b>Vídeo 03</b><small>Na sua biblioteca</small></div>
                  </div>
                </div>
                <div className="marketing-preview-bottom">
                  <div><CalendarClock size={16} /><span><b>Programação</b><small>Seus próximos horários em um só lugar</small></span></div>
                  <span className="marketing-mini-arrow"><ArrowRight size={15} /></span>
                </div>
              </div>
            </div>
            <div className="marketing-float-card"><span><Check size={14} /></span><div><b>Seu fluxo, organizado</b><small>Do vídeo à programação</small></div></div>
          </div>
        </section>

        <section className="marketing-strip">
          <span>UMA ROTINA MAIS ORGANIZADA</span>
          <i />
          <span>UM FLUXO MAIS CLARO</span>
          <i />
          <span>MAIS FOCO NA CRIAÇÃO</span>
        </section>

        <section className="marketing-section" id="recursos">
          <div className="marketing-section-heading">
            <div className="marketing-kicker">TUDO CONECTADO</div>
            <h2>O trabalho de conteúdo, <span>sem a bagunça.</span></h2>
            <p>Chega de espalhar arquivos, modelos e horários por ferramentas diferentes.</p>
          </div>
          <div className="marketing-feature-grid">
            {features.map((feature) => (
              <article className="marketing-feature" key={feature.number}>
                <div className="marketing-feature-top"><span className="marketing-feature-icon"><feature.icon size={20} /></span><small>{feature.number}</small></div>
                <h3>{feature.title}</h3>
                <p>{feature.description}</p>
                <span className="marketing-feature-line" />
              </article>
            ))}
          </div>
        </section>

        <section className="marketing-how" id="como-funciona">
          <div className="marketing-how-copy">
            <div className="marketing-kicker">SIMPLES DE ACOMPANHAR</div>
            <h2>Do arquivo à publicação. <span>Em um fluxo só.</span></h2>
            <p>Tenha clareza sobre o que já está pronto, o que vem depois e onde cada conteúdo está na sua rotina.</p>
            <Link to="/auth" className="marketing-inline-cta">Organizar meu conteúdo <ArrowRight size={16} /></Link>
          </div>
          <div className="marketing-steps">
            {steps.map(([title, description], index) => (
              <div className="marketing-step" key={title}>
                <span className="marketing-step-number">0{index + 1}</span>
                <div><h3>{title}</h3><p>{description}</p></div>
                {index < steps.length - 1 && <span className="marketing-step-connector" />}
              </div>
            ))}
          </div>
        </section>

        <section className="marketing-final-cta">
          <div className="marketing-final-icon"><Sparkles size={22} /></div>
          <div><div className="marketing-kicker">SEU PRÓXIMO CONTEÚDO COMEÇA AQUI</div><h2>Deixe a organização com a AutoDark.</h2><p>Abra seu espaço e coloque sua rotina de conteúdo em ordem.</p></div>
          <Link to="/auth" className="marketing-button">Acessar a AutoDark <ArrowRight size={17} /></Link>
        </section>
      </main>

      <footer className="marketing-footer">
        <Link to="/" aria-label="AutoDark início"><Brand /></Link>
        <span>Seu conteúdo. Seu ritmo.</span>
        <span>© {new Date().getFullYear()} AutoDark</span>
      </footer>
    </div>
  );
}
