import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { beginCaktoCheckout } from "@/lib/billing.functions";
import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  CalendarClock,
  Check,
  Clock3,
  Gauge,
  LockKeyhole,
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
  Mail,
  Users,
  MessageSquareText,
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
  const startCheckout = useServerFn(beginCaktoCheckout);
  const [checkoutLoading, setCheckoutLoading] = useState(false);

  async function subscribe() {
    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData.session) {
      window.location.assign("/auth");
      return;
    }
    setCheckoutLoading(true);
    try {
      const result = await startCheckout();
      if (result.url) window.location.assign(result.url);
      else toast.error(result.error ?? "Não foi possível iniciar o checkout.");
    } catch {
      toast.error("Não foi possível iniciar a contratação. Tente novamente.");
    } finally {
      setCheckoutLoading(false);
    }
  }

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
          <a href="#canais">Canais e ferramentas</a>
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
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify([
          { "@context": "https://schema.org", "@type": "Organization", "name": "AutoDark", "url": "https://autodarkia.lovable.app/", "logo": "https://autodarkia.lovable.app/autodark-logo.png", "email": "instance.com@gmail.com" },
          { "@context": "https://schema.org", "@type": "SoftwareApplication", "name": "AutoDark", "applicationCategory": "BusinessApplication", "operatingSystem": "Web", "url": "https://autodarkia.lovable.app/", "description": "Plataforma de gestão de conteúdo para contas dark, criadores, páginas de nicho e marcas. Organize vídeos, gerencie canais, planeje publicações e crie campanhas de e-mail.", "offers": [{ "@type": "Offer", "name": "Freemium", "price": "0", "priceCurrency": "BRL" }, { "@type": "Offer", "name": "Completo", "price": "29.90", "priceCurrency": "BRL" }] },
          { "@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [
            { "@type": "Question", "name": "O que é a AutoDark?", "acceptedAnswer": { "@type": "Answer", "text": "A AutoDark é uma plataforma de gestão de conteúdo e canais que reúne biblioteca de vídeos, modelos visuais, calendário editorial, gestão de destinos do Telegram e campanhas de e-mail." } },
            { "@type": "Question", "name": "A AutoDark funciona apenas para contas dark?", "acceptedAnswer": { "@type": "Answer", "text": "Não. A plataforma atende contas dark, páginas de nicho, criadores, perfis pessoais, negócios e marcas." } },
            { "@type": "Question", "name": "Quais canais estão disponíveis na AutoDark?", "acceptedAnswer": { "@type": "Answer", "text": "O Instagram oferece conexão e publicação de Reels para contas compatíveis. O módulo Telegram permite organizar destinos e mensagens, com envio automático dependente da configuração. O módulo de e-mail permite criar e agendar campanhas. YouTube Shorts e TikTok estão no planejamento." } },
            { "@type": "Question", "name": "A AutoDark permite criar campanhas de e-mail?", "acceptedAnswer": { "@type": "Answer", "text": "Sim. O módulo permite gerenciar contatos próprios, listas, criar campanhas, visualizar mensagens e programar envios." } },
            { "@type": "Question", "name": "Quanto custa a AutoDark?", "acceptedAnswer": { "@type": "Answer", "text": "A AutoDark oferece um plano Freemium gratuito e um plano Completo por R$ 29,90 por mês." } }
          ] }
        ]) }} />
        <section className="marketing-hero">
          <div className="marketing-hero-copy" data-reveal="left">
            <h1>
              Gestão de conteúdo e canais.
              <span> Tudo conectado à sua rotina.</span>
            </h1>
            <p className="marketing-lead">
              A AutoDark é uma plataforma de gestão de conteúdo para criadores, páginas de nicho, contas dark e marcas. Organize vídeos, gerencie Instagram e Telegram, planeje publicações e crie campanhas de e-mail em um só lugar.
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
                <div className="marketing-platform-item"><Music2 size={25} /><span><strong>TikTok</strong><small>Em breve</small></span></div>
                <div className="marketing-platform-item"><Send size={24} /><span><strong>Telegram</strong><small>Gestão de grupos</small></span></div>
                <div className="marketing-platform-item"><Mail size={24} /><span><strong>E-mail</strong><small>Campanhas</small></span></div>
              </div>
              <div className="marketing-platforms-group" aria-hidden="true">
                <div className="marketing-platform-item marketing-platform-active"><Instagram size={25} /><span><strong>Instagram</strong><small>Integração ativa</small></span></div>
                <div className="marketing-platform-item"><Youtube size={25} /><span><strong>YouTube Shorts</strong><small>Em breve</small></span></div>
                <div className="marketing-platform-item"><Music2 size={25} /><span><strong>TikTok</strong><small>Em breve</small></span></div>
                <div className="marketing-platform-item"><Send size={24} /><span><strong>Telegram</strong><small>Gestão de grupos</small></span></div>
                <div className="marketing-platform-item"><Mail size={24} /><span><strong>E-mail</strong><small>Campanhas</small></span></div>
              </div>
            </div>
          </div>
        </section>

        <section className="marketing-section" id="recursos">
          <div className="marketing-section-heading" data-reveal>
            <h2>Sua operação de conteúdo, <span>sob controle.</span></h2>
            <p>Da produção em escala de contas dark à gestão de um perfil pessoal ou comercial: organize conteúdos, canais, campanhas, modelos visuais e horários em uma plataforma de gestão de redes sociais.</p>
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
              <p>Centralize a rotina de conteúdo: biblioteca de mídia, gestão de Instagram, organização de grupos do Telegram, campanhas de e-mail, calendário editorial e acompanhamento da operação.</p>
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
              <article className="marketing-capability-card" data-reveal>
                <span className="marketing-capability-icon"><Users size={21}/></span><small>GESTÃO DO TELEGRAM</small>
                <h3>Organize grupos e canais</h3><p>Centralize destinos, organize mensagens e acompanhe o planejamento de conteúdo para diferentes grupos e canais.</p><span className="marketing-capability-index">07</span>
              </article>
              <article className="marketing-capability-card" data-reveal>
                <span className="marketing-capability-icon"><Mail size={21}/></span><small>CAMPANHAS DE E-MAIL</small>
                <h3>Gerencie contatos e campanhas</h3><p>Crie listas próprias, importe contatos com consentimento, monte campanhas, visualize mensagens e programe envios.</p><span className="marketing-capability-index">08</span>
              </article>
              <article className="marketing-capability-card" data-reveal>
                <span className="marketing-capability-icon"><MessageSquareText size={21}/></span><small>ORGANIZAÇÃO MULTICANAL</small>
                <h3>Planeje sua operação em conjunto</h3><p>Visualize a programação do Instagram, Telegram e campanhas de e-mail em um calendário central.</p><span className="marketing-capability-index">09</span>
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

        <section className="marketing-product-tour" id="visao-geral">
          <div className="marketing-product-tour-inner">
            <div className="marketing-product-tour-heading" data-reveal>
              <span>POR DENTRO DA AUTODARK</span>
              <h2>Uma visão clara de <em>toda a sua rotina.</em></h2>
              <p>Biblioteca, programação e publicações reunidas em um fluxo visual. Esta prévia é ilustrativa e representa as áreas principais da plataforma.</p>
            </div>
            <div className="marketing-product-frame" data-reveal>
              <aside className="marketing-product-sidebar">
                <div className="marketing-product-brand"><span>AD</span><b>AutoDark</b></div>
                <div className="marketing-product-nav active"><Clapperboard size={15}/> Biblioteca</div>
                <div className="marketing-product-nav"><CalendarClock size={15}/> Agendamento</div>
                <div className="marketing-product-nav"><Gauge size={15}/> Visão geral</div>
                <div className="marketing-product-sidebar-bottom"><span className="marketing-product-avatar">AD</span><span><b>Seu workspace</b><small>Área de conteúdo</small></span></div>
              </aside>
              <div className="marketing-product-content">
                <div className="marketing-product-topline"><div><small>WORKSPACE / BIBLIOTECA</small><h3>Seus conteúdos</h3></div><span className="marketing-product-add">+ Adicionar vídeo</span></div>
                <div className="marketing-product-metrics">
                  <div><small>NA BIBLIOTECA</small><strong>24</strong><span>vídeos organizados</span></div>
                  <div><small>NA PROGRAMAÇÃO</small><strong>08</strong><span>próximos conteúdos</span></div>
                  <div><small>PUBLICADOS</small><strong>16</strong><span>no seu histórico</span></div>
                </div>
                <div className="marketing-product-list-head"><b>Conteúdos recentes</b><span>Status <i/> Data <i/> Canal</span></div>
                <div className="marketing-product-video-row"><span className="marketing-product-thumb thumb-a"><Play size={13} fill="currentColor"/></span><span><b>Conteúdo 01</b><small>Vídeo vertical · 00:32</small></span><em className="ready">Pronto</em><time>Hoje</time><strong>Instagram</strong></div>
                <div className="marketing-product-video-row"><span className="marketing-product-thumb thumb-b"><Play size={13} fill="currentColor"/></span><span><b>Conteúdo 02</b><small>Vídeo vertical · 00:48</small></span><em className="scheduled">Agendado</em><time>Amanhã</time><strong>Instagram</strong></div>
                <div className="marketing-product-video-row"><span className="marketing-product-thumb thumb-c"><Play size={13} fill="currentColor"/></span><span><b>Conteúdo 03</b><small>Vídeo vertical · 00:27</small></span><em className="draft">Na biblioteca</em><time>—</time><strong>—</strong></div>
              </div>
            </div>
          </div>
        </section>

        <section className="marketing-proof" id="canais">
          <div className="marketing-proof-heading" data-reveal>
            <h2>Uma plataforma. <span>Várias frentes da sua operação.</span></h2>
            <p>A AutoDark reúne ferramentas para manter diferentes canais e rotinas de conteúdo organizados, sem confundir recursos disponíveis com integrações futuras.</p>
          </div>
          <div className="marketing-capability-grid">
            <article className="marketing-capability-card" data-reveal><span className="marketing-capability-icon"><Instagram size={21}/></span><small>INSTAGRAM · DISPONÍVEL</small><h3>Organize e publique Reels</h3><p>Conecte contas compatíveis, organize vídeos, prepare modelos visuais e acompanhe a programação e o status das publicações.</p></article>
            <article className="marketing-capability-card" data-reveal><span className="marketing-capability-icon"><Send size={21}/></span><small>TELEGRAM · PAINEL DISPONÍVEL</small><h3>Administre seus destinos</h3><p>Organize diferentes grupos e canais, prepare mensagens e gerencie seu planejamento. O envio automático depende da configuração da integração.</p></article>
            <article className="marketing-capability-card" data-reveal><span className="marketing-capability-icon"><Mail size={21}/></span><small>E-MAIL · MÓDULO DISPONÍVEL</small><h3>Crie campanhas para sua audiência</h3><p>Gerencie seus próprios contatos, listas e campanhas, com prévia da mensagem, agendamento e acompanhamento dos resultados.</p></article>
          </div>
          <p className="text-xs text-muted-foreground mt-5">YouTube Shorts e TikTok fazem parte do planejamento de expansão e ainda não são apresentados como integrações ativas.</p>
        </section>

        <section className="marketing-proof" id="depoimentos">
          <div className="marketing-proof-heading" data-reveal>
            <h2>Quem usa a AutoDark. <span>Tem espaço para contar.</span></h2>
            <p>Uma área dedicada para reunir relatos, experiências e resultados de quem utiliza a plataforma.</p>
          </div>
          <div className="marketing-proof-marquee" aria-label="Espaço para depoimentos de usuários">
            <div className="marketing-proof-track">
              {[1, 2, 3, 4, 5, 6].map((item) => (
                <article className="marketing-proof-card" key={"testimonial-" + item}>
                  <div className="marketing-proof-placeholder">
                    <span className="marketing-proof-placeholder-icon"><Instagram size={23}/></span>
                    <strong>Depoimento de usuário</strong>
                    <small>Adicione aqui um relato real de quem usa a AutoDark.</small>
                  </div>
                </article>
              ))}
              {[1, 2, 3, 4, 5, 6].map((item) => (
                <article className="marketing-proof-card" key={"testimonial-copy-" + item} aria-hidden="true">
                  <div className="marketing-proof-placeholder">
                    <span className="marketing-proof-placeholder-icon"><Instagram size={23}/></span>
                    <strong>Depoimento de usuário</strong>
                    <small>Adicione aqui um relato real de quem usa a AutoDark.</small>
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
                <p className="marketing-plan-description">Comece sem custo: organize seus vídeos, conheça a plataforma e dê os primeiros passos para estruturar sua rotina de conteúdo.</p>
                <div className="marketing-plan-price"><strong>R$ 0</strong><span>para sempre</span></div>
                <Link to="/auth" className="marketing-plan-button marketing-plan-button-secondary">Começar grátis <ArrowRight size={16}/></Link>
                <div className="marketing-plan-divider"/>
                <p className="marketing-plan-includes">O essencial para começar</p>
                <ul>
                  <li><Check size={15}/> 1 canal Instagram conectado</li>
                  <li><Check size={15}/> Até 20 vídeos na biblioteca</li>
                  <li><Check size={15}/> 1 modelo visual por canal</li>
                  <li><Check size={15}/> Até 3 horários semanais para planejamento</li>
                  <li><Check size={15}/> Painel básico de acompanhamento</li>
                </ul>
              </article>
              <article className="marketing-plan-card marketing-plan-card-featured" data-reveal>
                <div className="marketing-plan-ribbon">MAIS COMPLETO</div>
                <div className="marketing-plan-label">PARA SUA ROTINA CRESCER</div>
                <h3>Completo</h3>
                <p className="marketing-plan-description">Para quem publica com frequência e quer uma rotina mais organizada: reúna modelos visuais, programação e acompanhamento das publicações em um só lugar.</p>
                <div className="marketing-plan-price"><strong>R$ 29,90</strong><span>/ mês</span></div>
                <button type="button" className="marketing-plan-button marketing-plan-button-primary" onClick={subscribe} disabled={checkoutLoading}>{checkoutLoading ? "Preparando checkout…" : "Quero o plano completo"} {!checkoutLoading && <ArrowRight size={16}/>}</button>
                <div className="marketing-plan-divider"/>
                <p className="marketing-plan-includes">A experiência completa da AutoDark</p>
                <ul>
                  <li><Check size={15}/> Até 5 canais Instagram conectados</li>
                  <li><Check size={15}/> Até 500 vídeos por canal</li>
                  <li><Check size={15}/> Modelos visuais sem limite artificial</li>
                  <li><Check size={15}/> Horários semanais ilimitados</li>
                  <li><Check size={15}/> Publicação automática de Reels</li>
                  <li><Check size={15}/> IA para variações de legendas e edição em lote</li>
                  <li><Check size={15}/> Painel e histórico completos</li>
                </ul>
              </article>
            </div>
            <div className="marketing-plan-comparison" aria-label="Comparação dos planos">
              <div className="marketing-plan-comparison-heading">
                <span>COMPARE AS EXPERIÊNCIAS</span>
                <h3>Escolha o ritmo da sua operação.</h3>
                <p>Compare o que cada plano oferece e escolha o nível de recursos adequado à sua rotina.</p>
              </div>
              <div className="marketing-plan-comparison-table">
                <div className="marketing-plan-comparison-row marketing-plan-comparison-head">
                  <span>O que está incluído</span><strong>Freemium</strong><strong>Completo</strong>
                </div>
                <div className="marketing-plan-comparison-row"><span>Acesso à plataforma</span><span>Sim</span><strong>Sim</strong></div>
                <div className="marketing-plan-comparison-row"><span>Canais Instagram</span><span>1</span><strong>Até 5</strong></div>
                <div className="marketing-plan-comparison-row"><span>Vídeos por canal</span><span>Até 20</span><strong>Até 500</strong></div>
                <div className="marketing-plan-comparison-row"><span>Modelos visuais</span><span>1 por canal</span><strong>Sem limite artificial</strong></div>
                <div className="marketing-plan-comparison-row"><span>Horários semanais</span><span>Até 3</span><strong>Ilimitados</strong></div>
                <div className="marketing-plan-comparison-row"><span>Publicação automática de Reels</span><span>—</span><strong><Check size={16}/></strong></div>
                <div className="marketing-plan-comparison-row"><span>Variações de legendas com IA</span><span>—</span><strong><Check size={16}/></strong></div>
                <div className="marketing-plan-comparison-row"><span>Edição e preparação em lote</span><span>—</span><strong><Check size={16}/></strong></div>
                <div className="marketing-plan-comparison-row"><span>Painel e histórico</span><span>Básicos</span><strong>Completos</strong></div>
              </div>
              <p className="marketing-plan-comparison-footnote">Os recursos e condições de cada plano são apresentados na própria plataforma.</p>
            </div>
          </div>
        </section>

        <section className="marketing-trust" id="seguranca">
          <div className="marketing-trust-inner">
            <div className="marketing-trust-heading" data-reveal>
              <span>CONEXÃO E TRANSPARÊNCIA</span>
              <h2>Seu conteúdo sob controle. <em>Sua conta também.</em></h2>
              <p>A AutoDark foi pensada para organizar sua operação sem complicar o acesso aos seus canais.</p>
            </div>
            <div className="marketing-trust-grid">
              <article data-reveal><span><ShieldCheck size={21}/></span><h3>Autorização oficial da Meta</h3><p>A conexão com o Instagram acontece pelo fluxo oficial de autorização da Meta.</p></article>
              <article data-reveal><span><LockKeyhole size={21}/></span><h3>Sem informar sua senha aqui</h3><p>Você autoriza o acesso pela Meta, sem precisar digitar sua senha do Instagram na AutoDark.</p></article>
              <article data-reveal><span><Layers3 size={21}/></span><h3>Canais apresentados com clareza</h3><p>O Instagram oferece publicação de Reels. O painel do Telegram e o módulo de campanhas de e-mail estão disponíveis; o envio automático pelo Telegram depende da configuração da integração. YouTube Shorts e TikTok seguem no planejamento.</p></article>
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
                <p>A AutoDark é uma plataforma de gestão de conteúdo e canais. Ela reúne biblioteca de vídeos, modelos visuais, calendário de publicações, gestão de destinos do Telegram e campanhas de e-mail. É especialmente útil para contas dark, páginas de nicho, criadores e marcas.</p>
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
                <p>O Instagram possui conexão e publicação de Reels para contas compatíveis. O módulo de gestão do Telegram está disponível para organizar destinos e mensagens, enquanto o envio automático depende da configuração da integração. O módulo de campanhas de e-mail permite gerenciar contatos e campanhas. YouTube Shorts e TikTok estão no planejamento e ainda não são integrações ativas.</p>
              </details>
              <details>
                <summary>Posso criar campanhas de e-mail na AutoDark?<span>+</span></summary>
                <p>Sim. Você pode gerenciar seus próprios contatos e listas, importar contatos com consentimento, criar campanhas, visualizar a prévia do e-mail e programar envios. Os resultados de entrega e engajamento ficam associados às campanhas.</p>
              </details>
              <details>
                <summary>Posso administrar mais de um grupo ou canal no Telegram?<span>+</span></summary>
                <p>Sim. O painel permite organizar diferentes destinos, como grupos e canais com finalidades distintas. O envio automático depende da configuração do bot e da integração.</p>
              </details>
              <details>
                <summary>Como conecto minha conta do Instagram?<span>+</span></summary>
                <p>A conexão é feita pela autorização oficial da Meta, dentro das configurações da AutoDark. Você revisa e concede as permissões solicitadas por esse fluxo.</p>
              </details>
              <details>
                <summary>Posso usar a AutoDark em perfis que não são dark?<span>+</span></summary>
                <p>Sim. A AutoDark atende operações de contas dark, páginas de nicho, perfis pessoais, criadores de conteúdo, negócios e marcas.</p>
              </details>
              <details>
                <summary>Como funciona a publicação automática?<span>+</span></summary>
                <p>Depois de conectar uma conta compatível e configurar seus horários, os vídeos entram na fila e são publicados conforme a programação definida. Atualmente, a publicação automática disponível é para Instagram Reels.</p>
              </details>
              <details>
                <summary>Posso cancelar ou alterar meu plano?<span>+</span></summary>
                <p>Você pode consultar as condições do plano contratado na sua conta e solicitar suporte pelos canais de atendimento da AutoDark.</p>
              </details>
              <details>
                <summary>Como consigo ajuda se tiver algum problema?<span>+</span></summary>
                <p>Consulte os canais de atendimento disponibilizados na plataforma. Se a dúvida for sobre a conexão do Instagram, você também pode revisar as permissões no fluxo de autorização da Meta.</p>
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
        <nav className="marketing-footer-links" aria-label="Links institucionais">
          <Link to="/privacy">Política de Privacidade</Link>
          <Link to="/terms">Termos de Uso</Link>
          <Link to="/data-deletion">Exclusão de dados</Link>
          <a href="mailto:instance.com@gmail.com">Contato</a>
        </nav>
        <span>© {new Date().getFullYear()} Todos os direitos reservados. AutoDark byInstance</span>
      </footer>
    </div>
  );
}
