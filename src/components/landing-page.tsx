import { useEffect } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  CalendarClock,
  Check,
  Clock3,
  Gauge,
  ShieldCheck,
  WandSparkles,
  Clapperboard,
  Instagram,
  Layers3,
  Play,
  Sparkles,
  Send,
  Youtube,
  Music2,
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
  useEffect(() => {
    const elements = document.querySelectorAll<HTMLElement>("[data-reveal]");
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      elements.forEach((element) => element.classList.add("is-visible"));
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        }
      }),
      { threshold: 0.12, rootMargin: "0px 0px -45px 0px" },
    );
    elements.forEach((element) => observer.observe(element));
    return () => observer.disconnect();
  }, []);

  return (
    <div className="marketing-page">
      <header className="marketing-header">
        <Link to="/" aria-label="AutoDark início">
          <Brand />
        </Link>
        <nav className="marketing-nav" aria-label="Navegação principal">
          <a href="#recursos">Recursos</a>
          <a href="#como-funciona">Como funciona</a>
          <a href="#provas-reais">Provas reais</a>
          <a href="#assinatura">Planos</a>
          <a href="#duvidas">Dúvidas</a>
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
          <div className="marketing-hero-copy" data-reveal="left">
            <h1>
              Cresça com conteúdo.
              <span> Organize tudo em um só lugar.</span>
            </h1>
            <p className="marketing-lead">
              Organize sua biblioteca, planeje sua programação e prepare seus conteúdos para diferentes canais, em uma só plataforma.
            </p>
            <div className="marketing-hero-actions">
              <Link to="/auth" className="marketing-button">
                Começar agora <ArrowRight size={17} />
              </Link>
              <a href="#recursos" className="marketing-text-link">
                Conhecer a plataforma <Play size={14} />
              </a>
            </div>
          </div>

          <div className="marketing-visual" data-reveal="right" aria-label="Prévia ilustrativa da plataforma AutoDark">
            <div className="marketing-glow" />
            <div className="marketing-window">
              <div className="marketing-window-top">
                <div className="marketing-window-brand"><img src="/autodark-logo.png" alt="AutoDark" /></div>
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

        <section className="marketing-strip" data-reveal>
          <span>PENSADA PARA CONTAS DARK</span>
          <i />
          <span>FLEXÍVEL PARA TODO TIPO DE PERFIL</span>
          <i />
          <span>MAIS TEMPO PARA CRESCER</span>
        </section>

        <section className="marketing-platforms" aria-label="Plataformas de conteúdo">
          <div className="marketing-platforms-viewport">
            <div className="marketing-platforms-track">
              <div className="marketing-platforms-group">
                <div className="marketing-platform-item marketing-platform-active"><Instagram size={25} /><span><strong>Instagram</strong><small>Integração ativa</small></span></div>
                <div className="marketing-platform-item"><Youtube size={25} /><span><strong>YouTube Shorts</strong><small>Em breve</small></span></div>
                <div className="marketing-platform-item"><Music2 size={25} /><span><strong>TikTok</strong><small>Plataforma de conteúdo</small></span></div>
                <div className="marketing-platform-item"><Send size={24} /><span><strong>Telegram</strong><small>Em breve</small></span></div>
              </div>
              <div className="marketing-platforms-group" aria-hidden="true">
                <div className="marketing-platform-item marketing-platform-active"><Instagram size={25} /><span><strong>Instagram</strong><small>Integração ativa</small></span></div>
                <div className="marketing-platform-item"><Youtube size={25} /><span><strong>YouTube Shorts</strong><small>Plataforma de conteúdo</small></span></div>
                <div className="marketing-platform-item"><Music2 size={25} /><span><strong>TikTok</strong><small>Plataforma de conteúdo</small></span></div>
                <div className="marketing-platform-item"><Send size={24} /><span><strong>Telegram</strong><small>Canal de distribuição</small></span></div>
              </div>
            </div>
          </div>
          <p className="marketing-platforms-note">Um só lugar para organizar sua presença no Instagram, YouTube Shorts, TikTok e Telegram.</p>
        </section>

        <section className="marketing-section" id="recursos">
          <div className="marketing-section-heading" data-reveal>
            <h2>Sua operação de conteúdo, <span>sob controle.</span></h2>
            <p>Da produção em escala de contas dark à gestão de um perfil pessoal ou comercial: mantenha vídeos, modelos e horários organizados em um só lugar.</p>
          </div>
          <div className="marketing-feature-grid" data-reveal>
            {features.map((feature) => (
              <article className="marketing-feature" key={feature.number} data-reveal>
                <div className="marketing-feature-top"><span className="marketing-feature-icon"><feature.icon size={20} /></span><small>{feature.number}</small></div>
                <h3>{feature.title}</h3>
                <p>{feature.description}</p>
                <span className="marketing-feature-line" />
              </article>
            ))}
          </div>
        </section>

        <section className="marketing-capabilities">
          <div className="marketing-capabilities-inner">
            <div className="marketing-capabilities-heading" data-reveal>
              <h2>Ferramentas para gerenciar <span>toda a rotina de conteúdo.</span></h2>
              <p>Do arquivo de vídeo à publicação: conheça as funções que ajudam a organizar, preparar, programar e acompanhar sua operação — especialmente útil para contas dark e páginas de nicho.</p>
            </div>
            <div className="marketing-capability-grid">
              <article className="marketing-capability-card" data-reveal>
                <span className="marketing-capability-icon"><Clapperboard size={21}/></span>
                <small>BIBLIOTECA DE VÍDEOS</small>
                <h3>Organize seus conteúdos</h3>
                <p>Adicione vídeos, pesquise, filtre e ordene sua biblioteca. Selecione vários arquivos de uma vez para agilizar a organização.</p>
                <span className="marketing-capability-index">01</span>
              </article>
              <article className="marketing-capability-card" data-reveal>
                <span className="marketing-capability-icon"><Layers3 size={21}/></span>
                <small>MODELOS VISUAIS</small>
                <h3>Mantenha sua identidade</h3>
                <p>Crie e reutilize modelos visuais para aplicar uma apresentação consistente aos conteúdos da sua conta.</p>
                <span className="marketing-capability-index">02</span>
              </article>
              <article className="marketing-capability-card" data-reveal>
                <span className="marketing-capability-icon"><CalendarClock size={21}/></span>
                <small>GRADE SEMANAL</small>
                <h3>Defina dias e horários</h3>
                <p>Configure sua rotina de publicação e distribua os conteúdos nos horários que fazem sentido para sua operação.</p>
                <span className="marketing-capability-index">03</span>
              </article>
              <article className="marketing-capability-card" data-reveal>
                <span className="marketing-capability-icon"><Clock3 size={21}/></span>
                <small>AGENDAMENTO</small>
                <h3>Visualize o que vem a seguir</h3>
                <p>Acompanhe sua programação em calendário semanal ou lista e tenha uma visão clara das próximas publicações.</p>
                <span className="marketing-capability-index">04</span>
              </article>
              <article className="marketing-capability-card" data-reveal>
                <span className="marketing-capability-icon"><Send size={21}/></span>
                <small>PUBLICAÇÕES</small>
                <h3>Acompanhe cada etapa</h3>
                <p>Consulte a fila, veja o status das publicações e identifique conteúdos que precisam de atenção.</p>
                <span className="marketing-capability-index">05</span>
              </article>
              <article className="marketing-capability-card" data-reveal>
                <span className="marketing-capability-icon"><Gauge size={21}/></span>
                <small>PAINEL DE CONTROLE</small>
                <h3>Tenha uma visão geral</h3>
                <p>Veja seus vídeos na fila, a autonomia estimada da programação, os conteúdos publicados e os pontos de atenção.</p>
                <span className="marketing-capability-index">06</span>
              </article>
            </div>
          </div>
        </section>

        <section className="marketing-how" id="como-funciona">
          <div className="marketing-how-copy" data-reveal="left">
            <h2>Da ideia à publicação. <span>Em um fluxo só.</span></h2>
            <p>Se você administra uma conta dark, um perfil de nicho ou uma marca pessoal, acompanhe o que está pronto e o que vem a seguir.</p>
            <Link to="/auth" className="marketing-inline-cta">Organizar meu conteúdo <ArrowRight size={16} /></Link>
          </div>
          <div className="marketing-steps" data-reveal="right">
            {steps.map(([title, description], index) => (
              <div className="marketing-step" key={title} data-reveal>
                <span className="marketing-step-number">0{index + 1}</span>
                <div><h3>{title}</h3><p>{description}</p></div>
                {index < steps.length - 1 && <span className="marketing-step-connector" />}
              </div>
            ))}
          </div>
        </section>

        <section className="marketing-proof" id="provas-reais">
          <div className="marketing-proof-heading" data-reveal>
            <h2>Provas reais. <span>Experiências reais.</span></h2>
            <p>Espaço para mostrar experiências reais de quem organiza e publica conteúdo com a AutoDark — em contas dark e outros tipos de perfil.</p>
          </div>
          <div className="marketing-proof-marquee" aria-label="Carrossel de provas reais">
            <div className="marketing-proof-track">
              {[1, 2, 3, 4, 5, 6].map((item) => (
                <article className="marketing-proof-card" key={`proof-${item}`}>
                  <div className="marketing-proof-placeholder">
                    <span className="marketing-proof-placeholder-icon"><Instagram size={23}/></span>
                    <strong>Seu print aqui</strong>
                    <small>Adicione sua prova real {String(item).padStart(2, "0")}</small>
                  </div>
                </article>
              ))}
              {[1, 2, 3, 4, 5, 6].map((item) => (
                <article className="marketing-proof-card" key={`proof-copy-${item}`} aria-hidden="true">
                  <div className="marketing-proof-placeholder">
                    <span className="marketing-proof-placeholder-icon"><Instagram size={23}/></span>
                    <strong>Seu print aqui</strong>
                    <small>Adicione sua prova real {String(item).padStart(2, "0")}</small>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="marketing-pricing" id="assinatura">
          <div className="marketing-pricing-inner">
            <div className="marketing-pricing-heading" data-reveal>
                <h2>Comece grátis. <span>Evolua quando quiser.</span></h2>
              <p>Comece a estruturar sua operação de conteúdo gratuitamente. Quando quiser ampliar sua rotina, tenha acesso à experiência completa.</p>
            </div>
            <div className="marketing-pricing-grid">
              <article className="marketing-plan-card" data-reveal>
                <div className="marketing-plan-label">PARA COMEÇAR</div>
                <h3>Freemium</h3>
                <p className="marketing-plan-description">Para começar a organizar uma conta dark ou qualquer perfil de conteúdo.</p>
                <div className="marketing-plan-price"><strong>R$ 0</strong><span>para sempre</span></div>
                <Link to="/auth" className="marketing-plan-button marketing-plan-button-secondary">Começar grátis <ArrowRight size={16}/></Link>
                <div className="marketing-plan-divider"/>
                <p className="marketing-plan-includes">Ideal para dar os primeiros passos</p>
                <ul>
                  <li><Check size={15}/> Acesso à plataforma</li>
                  <li><Check size={15}/> Organização da biblioteca</li>
                  <li><Check size={15}/> Conheça os recursos essenciais</li>
                </ul>
              </article>
              <article className="marketing-plan-card marketing-plan-card-featured" data-reveal>
                <div className="marketing-plan-ribbon">MAIS COMPLETO</div>
                <div className="marketing-plan-label">PARA SUA ROTINA CRESCER</div>
                <h3>Completo</h3>
                <p className="marketing-plan-description">Mais recursos para quem publica com frequência e quer profissionalizar a operação.</p>
                <div className="marketing-plan-price"><strong>R$ 29,90</strong><span>/ mês</span></div>
                <Link to="/auth" className="marketing-plan-button marketing-plan-button-primary">Quero o plano completo <ArrowRight size={16}/></Link>
                <div className="marketing-plan-divider"/>
                <p className="marketing-plan-includes">Tudo para aproveitar a AutoDark</p>
                <ul>
                  <li><Check size={15}/> Todos os recursos da plataforma</li>
                  <li><Check size={15}/> Modelos visuais reutilizáveis</li>
                  <li><Check size={15}/> Programação de publicações</li>
                  <li><Check size={15}/> Acompanhamento da fila e status</li>
                  <li><Check size={15}/> Suporte à sua rotina de conteúdo</li>
                </ul>
              </article>
            </div>
          </div>
        </section>

        <section className="marketing-faq" id="duvidas">
          <div className="marketing-faq-inner">
            <div className="marketing-faq-heading" data-reveal>
              <h2>Ficou com alguma <span>dúvida?</span></h2>
              <p>Algumas respostas para você conhecer melhor a AutoDark.</p>
            </div>
            <div className="marketing-faq-list" data-reveal>
              <details>
                <summary>O que é a AutoDark?<span>+</span></summary>
                <p>A AutoDark é uma plataforma de gestão e programação de conteúdo, especialmente útil para quem opera contas dark, páginas de nicho e também perfis pessoais ou comerciais.</p>
              </details>
              <details>
                <summary>Preciso deixar o computador ligado para publicar?<span>+</span></summary>
                <p>Não. Depois que uma publicação está programada, o processo de publicação é executado pela infraestrutura da plataforma.</p>
              </details>
              <details>
                <summary>Posso organizar meus vídeos antes de agendar?<span>+</span></summary>
                <p>Sim. A biblioteca permite manter seus conteúdos organizados e acompanhar o que está pronto para entrar na programação.</p>
              </details>
              <details>
                <summary>Quais plataformas fazem parte da AutoDark?<span>+</span></summary>
                <p>A AutoDark está ampliando seu ecossistema para Instagram, YouTube Shorts, TikTok e Telegram. A integração com Instagram já está disponível; os demais canais estão previstos no nosso planejamento.</p>
              </details>
              <details>
                <summary>Como conecto minha conta do Instagram?<span>+</span></summary>
                <p>A conexão é feita pela autenticação oficial da Meta, dentro das configurações da plataforma. É necessário utilizar uma conta compatível com os requisitos do Instagram.</p>
              </details>
            </div>
          </div>
        </section>

        <section className="marketing-final-cta" data-reveal>
          <div className="marketing-final-icon"><Sparkles size={22} /></div>
          <div><div className="marketing-kicker">SEU PRÓXIMO CONTEÚDO COMEÇA AQUI</div><h2>Deixe a organização com a AutoDark.</h2><p>Abra seu espaço e coloque sua rotina de conteúdo em ordem.</p></div>
          <Link to="/auth" className="marketing-button">Acessar a AutoDark <ArrowRight size={17} /></Link>
        </section>
      </main>

      <footer className="marketing-footer">
        <Link to="/" aria-label="AutoDark início"><Brand /></Link>
        <span>Seu conteúdo. Seu ritmo.</span>
        <span>© {new Date().getFullYear()} Todos os direitos reservados. AutoDark byInstance</span>
      </footer>
    </div>
  );
}
