import { useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useRouter } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { LayoutDashboard, Clapperboard, Scan, CalendarDays, Send, Settings, Zap, Menu, LogOut, ArrowUpRight, Instagram, Youtube, Music2, Clock, Plus, ArrowRight, Film, X, ChevronLeft, ChevronRight, Keyboard, ChevronDown, CheckCircle2, AlertTriangle, CalendarClock, MessageCircle } from 'lucide-react';
import { useRef } from 'react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import type { WorkspaceData } from '@/lib/workspace';
import { needsRendering, projectQueue, queuedVideos, videoStatus } from '@/lib/queue';
const navigationGroups = [
  {
    section: 'Funções gerais',
    label: 'Geral',
    items: [
      { to: '/dashboard', label: 'Visão geral', icon: LayoutDashboard },
      { to: '/schedule', label: 'Calendário geral', icon: CalendarDays },
    ],
  },
  {
    section: 'Redes',
    label: 'Instagram',
    items: [
      { to: '/videos', label: 'Vídeos', icon: Clapperboard },
      { to: '/frames', label: 'Modelos visuais', icon: Scan },
      { to: '/publications', label: 'Publicações', icon: Send },
    ],
  },
  {
    section: 'Redes',
    label: 'Telegram',
    items: [{ to: '/telegram', label: 'Grupos e publicações', icon: MessageCircle }],
  },
  {
    section: 'Configurações',
    label: 'Configurações',
    items: [{ to: '/settings', label: 'Configurações', icon: Settings }],
  },
] as const;
const navigation = navigationGroups.flatMap((group) => group.items);
export function Brand() { return <img className="brand-logo" src="/autodark-logo.png" alt="AutoDark — Crie. Agende. Publique. Automaticamente." />; }
export function WorkspaceShell({ children, data }: { children: ReactNode; data?: WorkspaceData }) {
  const [open,setOpen] = useState(false);
  const [expandedGroups,setExpandedGroups] = useState<string[]>([]);
  const [shortcutsOpen,setShortcutsOpen] = useState(false);
  const path = useLocation().pathname;
  const navigate = useNavigate(); const qc = useQueryClient(); const router = useRouter();
  async function logout() { await qc.cancelQueries(); qc.clear(); await supabase.auth.signOut(); await navigate({ to: '/auth', replace: true }); }
  const name = data?.profile?.name || 'Meu espaço';
  useEffect(() => {
    if (!data) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing = target?.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target?.tagName ?? '');
      if (typing) return;
      if ((event.ctrlKey || event.metaKey) && event.key === '/') {
        event.preventDefault();
        setShortcutsOpen(true);
        return;
      }
      if (event.altKey && /^[1-7]$/.test(event.key)) {
        event.preventDefault();
        const destinations = ['/dashboard', '/frames', '/videos', '/publications', '/telegram', '/schedule', '/settings'] as const;
        const destination = destinations[Number(event.key) - 1];
        if (destination) void navigate({ to: destination });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [data, navigate]);
  return <div className="workspace">
    <header className="stream-header">
      <Link to={data ? '/dashboard' : '/'} search={{ channel: data?.channelId ?? undefined }} aria-label="AutoDark início"><Brand /></Link>
      {data?.accounts.some((account) => account.platform === 'instagram') && <label className="channel-switcher" aria-label="Canal ativo"><Instagram size={16}/><select value={data.channelId ?? ''} onChange={(event) => { const value = event.target.value; window.location.assign(value === '__add' ? '/settings' : `${path}?channel=${encodeURIComponent(value)}`); }}><option value="" disabled>Selecione um canal</option>{data.accounts.filter((account) => account.platform === 'instagram').map((account) => <option key={account.id} value={account.id}>@{account.username ?? account.provider_account_id}{account.status !== 'connected' ? ' · desconectada' : ''}</option>)}<option value="__add">+ Adicionar conta</option></select></label>}
      <nav className="stream-nav" aria-label="Navegação principal">
        {navigationGroups.map((group, index) => {
          const isNetwork = group.label === 'Instagram' || group.label === 'Telegram';
          const isActive = group.items.some(item => path === item.to);
          const expanded = expandedGroups.includes(group.label) || isActive;
          return <div className="nav-section" key={group.label}>
            {navigationGroups[index - 1]?.section !== group.section && <span className="stream-nav-label">{group.section}</span>}
            {!isNetwork ? <div className="stream-nav-group">{group.items.map(item => <Link key={item.to} to={data ? item.to : '/auth'} search={{ channel: data?.channelId ?? undefined }} className={`stream-link ${path === item.to ? 'active' : ''}`}><item.icon size={17} strokeWidth={1.8}/><span>{item.label}</span></Link>)}</div> : <div className={`stream-nav-group network-nav-group ${isActive ? 'has-active' : ''}`}>
              <button type="button" className={`network-nav-trigger ${isActive ? 'active' : ''}`} aria-expanded={expanded} onClick={() => setExpandedGroups(current => expanded ? current.filter(label => label !== group.label) : [...current, group.label])}>
                {group.label === 'Instagram' ? <Instagram size={18}/> : <MessageCircle size={18}/>}<span>{group.label}</span><ChevronDown size={15} className={expanded ? 'rotated' : ''}/>
              </button>
              {expanded && <div className="network-nav-panel">{group.items.map(item => <Link key={item.to} to={data ? item.to : '/auth'} search={{ channel: data?.channelId ?? undefined }} className={`stream-link ${path === item.to ? 'active' : ''}`}><item.icon size={16} strokeWidth={1.8}/><span>{item.label}</span></Link>)}</div>}
            </div>}
          </div>;
        })}
      </nav>
      <div className="header-actions flex items-center gap-2">
        {data ? <><Button variant="ghost" size="icon" title="Atalhos de teclado (Ctrl+/)" aria-label="Atalhos de teclado" onClick={() => setShortcutsOpen(true)}><Keyboard /></Button><Button variant="ghost" size="icon" title="Atualizar dados" aria-label="Atualizar dados" onClick={() => { void qc.invalidateQueries({ queryKey: ["workspace"] }); void router.invalidate(); }}><Clock /></Button><Button variant="ghost" size="icon" title="Sair da conta" aria-label="Sair da conta" onClick={logout}><LogOut /></Button><span className="avatar" title={name}>{name.slice(0,2).toUpperCase()}</span></> : <Button size="sm" asChild><Link to="/auth">Entrar <ArrowUpRight /></Link></Button>}
      </div>
      <Button className="mobile-menu" variant="ghost" size="icon" aria-label={open ? 'Fechar menu' : 'Abrir menu'} onClick={() => setOpen(!open)}>{open ? <X/> : <Menu/>}</Button>
    </header>
    {shortcutsOpen && <div className="shortcut-backdrop" role="presentation" onClick={() => setShortcutsOpen(false)}><section className="shortcut-dialog" role="dialog" aria-modal="true" aria-labelledby="shortcut-title" onClick={(event) => event.stopPropagation()}><div className="section-title"><h2 id="shortcut-title">Atalhos de teclado</h2><Button variant="ghost" size="icon" aria-label="Fechar atalhos" onClick={() => setShortcutsOpen(false)}><X /></Button></div><p className="subtitle">Use Alt + número para navegar rapidamente.</p>{[['Alt + 1','Visão geral'],['Alt + 2','Modelos visuais'],['Alt + 3','Vídeos'],['Alt + 4','Publicações do Instagram'],['Alt + 5','Grupos e publicações do Telegram'],['Alt + 6','Calendário geral'],['Alt + 7','Configurações'],['Ctrl + /','Abrir esta ajuda']].map(([key,label]) => <div className="shortcut-row" key={key}><span>{label}</span><kbd>{key}</kbd></div>)}</section></div>}
    {open && <nav className="mobile-navigation" aria-label="Menu mobile">
      {data?.accounts.some((account) => account.platform === 'instagram') && <div className="mobile-menu-account"><span className="stream-nav-label">Conta do Instagram</span><label className="channel-switcher" aria-label="Canal ativo"><Instagram size={16}/><select value={data.channelId ?? ''} onChange={(event) => { const value = event.target.value; window.location.assign(value === '__add' ? '/settings' : `${path}?channel=${encodeURIComponent(value)}`); }}><option value="" disabled>Selecione um canal</option>{data.accounts.filter((account) => account.platform === 'instagram').map((account) => <option key={account.id} value={account.id}>@{account.username ?? account.provider_account_id}{account.status !== 'connected' ? ' · desconectada' : ''}</option>)}<option value="__add">+ Adicionar conta</option></select></label></div>}
      {navigationGroups.map((group, index) => {
        const isNetwork = group.label === 'Instagram' || group.label === 'Telegram';
        const isActive = group.items.some(item => path === item.to);
        const expanded = expandedGroups.includes(group.label) || isActive;
        return <div className="mobile-nav-section" key={group.label}>
          {navigationGroups[index - 1]?.section !== group.section && <span className="stream-nav-label">{group.section}</span>}
          {!isNetwork ? <div className="mobile-nav-group">{group.items.map(item => <Link key={item.to} to={data ? item.to : '/auth'} search={{ channel: data?.channelId ?? undefined }} onClick={() => setOpen(false)} className={`nav-item ${path === item.to ? 'active' : ''}`}><item.icon size={18}/>{item.label}</Link>)}</div> : <div className="mobile-nav-group network-mobile-group">
            <button type="button" className={`network-nav-trigger ${isActive ? 'active' : ''}`} aria-expanded={expanded} onClick={() => setExpandedGroups(current => expanded ? current.filter(label => label !== group.label) : [...current, group.label])}>
              {group.label === 'Instagram' ? <Instagram size={18}/> : <MessageCircle size={18}/>}<span>{group.label}</span><ChevronDown size={15} className={expanded ? 'rotated' : ''}/>
            </button>
            {expanded && <div className="network-nav-panel">{group.items.map(item => <Link key={item.to} to={data ? item.to : '/auth'} search={{ channel: data?.channelId ?? undefined }} onClick={() => setOpen(false)} className={`nav-item ${path === item.to ? 'active' : ''}`}><item.icon size={17}/>{item.label}</Link>)}</div>}
          </div>}
        </div>;
      })}
      {data && <div className="mobile-menu-tools"><div className="mobile-menu-profile"><span className="avatar">{name.slice(0,2).toUpperCase()}</span><strong>{name}</strong></div><Button variant="outline" size="sm" onClick={() => { setShortcutsOpen(true); setOpen(false); }}><Keyboard size={16}/> Atalhos</Button><Button variant="outline" size="sm" onClick={() => { void qc.invalidateQueries({ queryKey: ["workspace"] }); void router.invalidate(); setOpen(false); }}><Clock size={16}/> Atualizar</Button><Button variant="outline" size="sm" onClick={logout}><LogOut size={16}/> Sair</Button></div>}
      {!data && <Button asChild className="w-full"><Link to="/auth">Entrar <ArrowUpRight/></Link></Button>}
    </nav>}
    <main className="content">{children}</main>
    <footer className="stream-footer"><span>AutoDark</span><span>Seu conteúdo. Seu ritmo.</span></footer>
  </div>;
}
export function Empty({ icon: Icon = Film, title, description, children }: { icon?: typeof Film; title: string; description: string; children?: ReactNode }) {
  return <div className="empty"><div className="empty-icon"><Icon size={26} strokeWidth={1.4}/></div><h3>{title}</h3><p>{description}</p>{children}</div>;
}
export function Accounts({ accounts = [] }: { accounts?: WorkspaceData['accounts'] }) {
  return <div className="account-list">{[{ name: 'Instagram', key: 'instagram', sub: 'Reels', icon: Instagram }, { name: 'TikTok', key: 'tiktok', sub: 'Em breve', icon: Music2 }, { name: 'YouTube', key: 'youtube', sub: 'Em breve', icon: Youtube }].map(p => {
    const connected = accounts.filter(a => a.platform === p.key && a.status === 'connected');
    return <div className="account-row" key={p.key}><div className="platform"><p.icon size={19}/></div><div className="detail"><strong>{p.name}</strong><p className="break-all">{connected.length ? connected.map(a => `@${a.username ?? a.provider_account_id}`).join(', ') : p.sub}</p></div><span className={`status-pill ${connected.length ? 'connected' : ''}`}>{connected.length ? 'Conectada' : p.key === 'instagram' ? 'Não conectada' : 'Em breve'}</span></div>;
  })}</div>;
}
export function PosterRail({ title, children, link, empty, channelId }: { title: string; children: ReactNode; link: '/videos' | '/frames' | '/publications'; empty?: boolean; channelId?: string | null }) {
  const rail = useRef<HTMLDivElement>(null);
  return <section className="rail-section"><div className="section-title"><h2>{title}</h2><div className="flex items-center gap-1"><Button variant="ghost" size="sm" asChild><Link to={link} search={{ channel: channelId ?? undefined }}>Ver todos <ArrowRight/></Link></Button>{!empty && <><Button variant="ghost" size="icon" aria-label={`Anterior ${title}`} onClick={() => rail.current?.scrollBy({ left: -500, behavior: 'smooth' })}><ChevronLeft/></Button><Button variant="ghost" size="icon" aria-label={`Próximo ${title}`} onClick={() => rail.current?.scrollBy({ left: 500, behavior: 'smooth' })}><ChevronRight/></Button></>}</div></div><div className={empty ? '' : 'poster-rail'} ref={rail}>{children}</div></section>;
}
export function FlowSteps({ current }: { current: number }) {
  return <nav className="flow-steps" aria-label="Fluxo de publicação">{[{ to:'/frames', name:'Modelo visual' }, { to:'/videos', name:'Vídeos e fila' }, { to:'/schedule', name:'Agendamento' }].map((s,i) => <Link to={s.to} key={s.to} className={current === i ? 'current' : ''}><span>0{i+1}</span>{s.name}{i<2 && <ArrowRight size={14}/>}</Link>)}</nav>;
}
export function Dashboard({ data }: { data?: WorkspaceData }) {
  const [networkOverview, setNetworkOverview] = useState({
    instagramPublications: [] as { id: string; status: string }[],
    instagramVideoCount: 0,
    telegramDestinations: [] as { id: string; status: string }[],
    telegramPublications: [] as { id: string; status: string }[],
    loaded: false,
  });
  useEffect(() => {
    if (!data?.userId) return;
    let active = true;
    void Promise.all([
      supabase.from("publications" as any).select("id,status").eq("user_id", data.userId),
      supabase.from("videos" as any).select("id", { count: "exact", head: true }).eq("user_id", data.userId),
      supabase.from("telegram_destinations" as any).select("id,status").eq("user_id", data.userId),
      supabase.from("telegram_publications" as any).select("id,status").eq("user_id", data.userId),
    ]).then(([instagramPubs, instagramVideos, telegramDestinations, telegramPubs]) => {
      if (!active) return;
      setNetworkOverview({
        instagramPublications: (instagramPubs.data ?? []) as { id: string; status: string }[],
        instagramVideoCount: instagramVideos.count ?? 0,
        telegramDestinations: (telegramDestinations.data ?? []) as { id: string; status: string }[],
        telegramPublications: (telegramPubs.data ?? []) as { id: string; status: string }[],
        loaded: true,
      });
    });
    return () => { active = false; };
  }, [data?.userId]);
  const videos = data?.videos ?? [];
  const pubs = data?.publications ?? [];
  const queue = queuedVideos(videos);
  const ready = queue.filter(v => !needsRendering(v));
  const timezone = data?.profile?.timezone ?? 'America/Sao_Paulo';
  const projected = projectQueue(ready, data?.slots ?? [], timezone, new Date(), pubs.filter(p => p.status !== 'cancelled').map(p => p.scheduled_at));
  const last = projected.at(-1)?.at;
  const days = last ? Math.max(1, Math.ceil((last.getTime() - Date.now()) / 86400000)) : 0;
  const connected = data?.accounts.find(a => a.id === data.channelId && a.platform === 'instagram' && a.status === 'connected');
  const channelPaused = connected?.paused ?? false;
  const failedCount = pubs.filter(p => p.status === 'failed').length;
  const attentionCount = Number(!connected) + Number(!data?.slots.length) + Number(!queue.length) + Number(failedCount > 0);
  const publishedCount = pubs.filter(p => p.status === 'published').length;
  const instagramAccounts = data?.accounts.filter(account => account.platform === 'instagram') ?? [];
  const connectedInstagramAccounts = instagramAccounts.filter(account => account.status === 'connected').length;
  const telegramQueued = networkOverview.telegramPublications.filter(item => item.status === 'queued' || item.status === 'processing').length;
  const telegramPublished = networkOverview.telegramPublications.filter(item => item.status === 'published').length;
  const telegramFailed = networkOverview.telegramPublications.filter(item => item.status === 'failed').length;
  const telegramDisconnected = networkOverview.telegramDestinations.filter(item => item.status !== 'connected').length;
  const instagramPublishedAll = networkOverview.instagramPublications.filter(item => item.status === 'published').length;
  const instagramPendingAll = networkOverview.instagramPublications.filter(item => ['queued', 'scheduled', 'pending', 'processing'].includes(item.status)).length;
  const instagramFailedAll = networkOverview.instagramPublications.filter(item => item.status === 'failed').length;
  const totalConnectedAccounts = connectedInstagramAccounts + networkOverview.telegramDestinations.filter(item => item.status === 'connected').length;
  const totalPending = instagramPendingAll + telegramQueued;
  const totalPublished = instagramPublishedAll + telegramPublished;
  const totalAttention = instagramFailedAll + telegramFailed + telegramDisconnected + (instagramAccounts.length - connectedInstagramAccounts);
  const firstName = data?.profile?.name?.split(' ')[0];
  return <WorkspaceShell {...(data ? {data} : {})}>
    <section className="ops-welcome">
      <div className="ops-welcome-copy">
        <span className="eyebrow">PAINEL DE OPERAÇÕES</span>
        <h1>{firstName ? `Olá, ${firstName}.` : 'Sua operação, em um só lugar.'}</h1>
        <p>{channelPaused ? 'Sua programação está pausada. Você pode revisar a fila e retomar quando estiver pronto.' : 'Acompanhe seus conteúdos, organize a programação e veja o que precisa da sua atenção.'}</p>
      </div>
      <div className="ops-welcome-actions">
        <Button asChild size="lg"><Link to={data ? '/settings' : '/auth'} search={{ channel: data?.channelId ?? undefined }}><Plus/> Gerenciar redes</Link></Button>
        <Button asChild variant="outline" size="lg"><Link to={data ? '/schedule' : '/auth'} search={{ channel: data?.channelId ?? undefined }}><CalendarDays/> Ver agenda</Link></Button>
      </div>
    </section>

    <section className="ops-metrics" aria-label="Resumo geral de todas as redes">
      <article className="ops-metric">
        <div className="ops-metric-top"><span>Contas e destinos ativos</span><span className="ops-metric-icon"><LayoutDashboard size={17}/></span></div>
        <strong>{totalConnectedAccounts.toString().padStart(2,'0')}</strong>
        <small>{connectedInstagramAccounts} conta(s) Instagram · {networkOverview.telegramDestinations.filter(item => item.status === 'connected').length} destino(s) Telegram</small>
      </article>
      <article className="ops-metric">
        <div className="ops-metric-top"><span>Publicações pendentes</span><span className="ops-metric-icon"><CalendarClock size={17}/></span></div>
        <strong>{totalPending.toString().padStart(2,'0')}</strong>
        <small>Instagram e fila manual do Telegram</small>
      </article>
      <article className="ops-metric">
        <div className="ops-metric-top"><span>Publicações concluídas</span><span className="ops-metric-icon"><CheckCircle2 size={17}/></span></div>
        <strong>{totalPublished.toString().padStart(2,'0')}</strong>
        <small>Somatório das redes integradas</small>
      </article>
      <article className="ops-metric">
        <div className="ops-metric-top"><span>Pontos de atenção</span><span className="ops-metric-icon"><AlertTriangle size={17}/></span></div>
        <strong>{totalAttention.toString().padStart(2,'0')}</strong>
        <small>Falhas ou conexões que precisam ser verificadas</small>
      </article>
    </section>

    <section className="ops-section">
      <div className="ops-section-heading"><div><span className="eyebrow">CENTRAL DE REDES</span><h2>Resumo por rede social</h2><p>Acompanhe o estado de cada integração em um só lugar.</p></div></div>
      <div className="ops-action-grid">
        <Link to="/settings" search={{ channel: data?.channelId ?? undefined }} className="ops-action-card">
          <span className="ops-action-icon"><Instagram size={20}/></span><strong>Instagram</strong>
          <p>{connectedInstagramAccounts} de {instagramAccounts.length} conta(s) conectada(s). {networkOverview.instagramVideoCount} vídeo(s) na biblioteca.</p>
          <span className="ops-action-link">{instagramPendingAll} pendente(s) · {instagramPublishedAll} publicada(s) <ArrowRight size={15}/></span>
          {instagramFailedAll > 0 && <small className="text-amber-600">{instagramFailedAll} publicação(ões) com falha</small>}
        </Link>
        <Link to="/telegram" className="ops-action-card">
          <span className="ops-action-icon"><MessageCircle size={20}/></span><strong>Telegram</strong>
          <p>{networkOverview.telegramDestinations.length} grupo(s) ou canal(is) cadastrado(s). Operação em modo manual.</p>
          <span className="ops-action-link">{telegramQueued} aguardando ação · {telegramPublished} publicado(s) <ArrowRight size={15}/></span>
          {telegramFailed + telegramDisconnected > 0 && <small className="text-amber-600">{telegramFailed} falha(s) · {telegramDisconnected} destino(s) sem conexão</small>}
        </Link>
        <article className="ops-action-card opacity-70">
          <span className="ops-action-icon"><Music2 size={20}/></span><strong>TikTok</strong>
          <p>Integração preparada para entrar no painel quando estiver disponível.</p>
          <span className="ops-action-link">Em breve</span>
        </article>
        <article className="ops-action-card opacity-70">
          <span className="ops-action-icon"><Youtube size={20}/></span><strong>YouTube Shorts</strong>
          <p>Integração preparada para entrar no painel quando estiver disponível.</p>
          <span className="ops-action-link">Em breve</span>
        </article>
      </div>
      {!networkOverview.loaded && <p className="subtitle">Atualizando indicadores das redes…</p>}
    </section>

    <section className="ops-section ops-attention-section">
      <div className="ops-section-heading"><div><span className="eyebrow">INSTAGRAM</span><h2>Operação do Instagram</h2><p>Fila de vídeos, grade de publicação e atividade da conta selecionada.</p></div></div>
      <div className="ops-section-heading">
        <div><span className="eyebrow">VISÃO GERAL</span><h2>O que precisa da sua atenção</h2><p>Resolva os pontos abaixo para manter sua operação pronta.</p></div>
        <span className={`ops-count ${attentionCount ? 'has-attention' : ''}`}>{attentionCount ? `${attentionCount} ${attentionCount === 1 ? 'item' : 'itens'}` : 'Tudo em ordem'}</span>
      </div>
      {attentionCount ? <div className="ops-attention-grid">
        {!connected && <Link to="/settings" search={{ channel: data?.channelId ?? undefined }} className="ops-attention-card"><span className="ops-attention-icon"><Instagram size={18}/></span><span><strong>Conectar Instagram</strong><small>Conecte sua conta para habilitar as publicações.</small></span><ArrowRight size={17}/></Link>}
        {!data?.slots.length && <Link to="/schedule" search={{ channel: data?.channelId ?? undefined }} className="ops-attention-card"><span className="ops-attention-icon"><CalendarDays size={18}/></span><span><strong>Configurar grade semanal</strong><small>Escolha os dias e horários da sua programação.</small></span><ArrowRight size={17}/></Link>}
        {!queue.length && <Link to="/videos" search={{ channel: data?.channelId ?? undefined }} className="ops-attention-card"><span className="ops-attention-icon"><Clapperboard size={18}/></span><span><strong>Adicionar conteúdos</strong><small>Sua fila está vazia. Importe vídeos para começar.</small></span><ArrowRight size={17}/></Link>}
        {failedCount > 0 && <Link to="/publications" className="ops-attention-card is-warning"><span className="ops-attention-icon"><AlertTriangle size={18}/></span><span><strong>{failedCount} publicação(ões) com falha</strong><small>Abra o histórico para consultar os detalhes.</small></span><ArrowRight size={17}/></Link>}
      </div> : <div className="ops-all-clear"><CheckCircle2 size={20}/><div><strong>Está tudo em ordem por aqui.</strong><p>Continue acompanhando sua fila e os próximos horários.</p></div></div>}
      {queue.some(needsRendering) && <div className="ops-processing-note"><Clock size={16}/><span>{queue.filter(needsRendering).length} vídeo(s) aguardam renderização da moldura. O serviço de processamento ainda não está conectado.</span></div>}
    </section>

    <section className="ops-section">
      <div className="ops-section-heading"><div><span className="eyebrow">FLUXO DE TRABALHO</span><h2>Organize sua próxima publicação</h2><p>Siga estas etapas para preparar seus conteúdos.</p></div></div>
      <div className="ops-action-grid">
        <Link to={data ? '/videos' : '/auth'} search={{ channel: data?.channelId ?? undefined }} className="ops-action-card"><span className="ops-action-number">01</span><span className="ops-action-icon"><Clapperboard size={20}/></span><strong>Biblioteca de vídeos</strong><p>Importe, encontre e revise os conteúdos que deseja publicar.</p><span className="ops-action-link">Abrir biblioteca <ArrowRight size={15}/></span></Link>
        <Link to={data ? '/frames' : '/auth'} search={{ channel: data?.channelId ?? undefined }} className="ops-action-card"><span className="ops-action-number">02</span><span className="ops-action-icon"><Scan size={20}/></span><strong>Modelos visuais</strong><p>Organize sua identidade visual e escolha as molduras disponíveis.</p><span className="ops-action-link">Ver modelos <ArrowRight size={15}/></span></Link>
        <Link to={data ? '/schedule' : '/auth'} search={{ channel: data?.channelId ?? undefined }} className="ops-action-card"><span className="ops-action-number">03</span><span className="ops-action-icon"><CalendarDays size={20}/></span><strong>Programação</strong><p>Defina os horários recorrentes e acompanhe o calendário.</p><span className="ops-action-link">Organizar agenda <ArrowRight size={15}/></span></Link>
      </div>
    </section>

    <section className="ops-section ops-queue-section">
      <PosterRail title="Sua fila de conteúdos" link="/videos" channelId={data?.channelId} empty={!queue.length}>{queue.length ? queue.slice(0,12).map((v,i) => <article className="poster-item" key={v.id}><div className="poster-cover"><video src={v.url} preload="metadata" muted playsInline/><span className="poster-badge">{needsRendering(v) ? 'Aguardando renderização' : 'Na fila'}</span><span className="poster-index">{String(i+1).padStart(2,'0')}</span></div><h3>{v.name}</h3><p>{Math.round(v.duration)}s · Instagram Reels</p></article>) : <Empty title="Sua fila está vazia" description="Adicione vídeos para começar a organizar suas próximas publicações."><Button variant="outline" asChild><Link to={data ? '/videos' : '/auth'} search={{ channel: data?.channelId ?? undefined }}><Plus/> Adicionar vídeos</Link></Button></Empty>}</PosterRail>
    </section>

    <div className="ops-lower-grid">
      <section className="ops-lower-card">
        <div className="section-title"><div><span className="eyebrow">PLANEJAMENTO</span><h2>Próximos horários</h2></div><Button variant="ghost" size="sm" asChild><Link to={data ? '/schedule' : '/auth'} search={{ channel: data?.channelId ?? undefined }}>Ver agenda <ArrowRight/></Link></Button></div>
        {projected.some(p => p.at) ? projected.slice(0,4).map(p => <div className="activity-row" key={p.video.id}><div><strong>{p.video.name}</strong><p className="subtitle">{p.at?.toLocaleString('pt-BR',{timeZone:timezone,day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'})}</p></div><span className="status-pill">Estimado</span></div>) : <Empty icon={CalendarDays} title="Nenhum horário previsto" description="Os próximos horários aparecem aqui quando houver vídeos prontos e uma grade configurada."/>}
      </section>
      <section className="ops-lower-card">
        <div className="section-title"><div><span className="eyebrow">IDENTIDADE VISUAL</span><h2>Seus modelos</h2></div><Button variant="ghost" size="sm" asChild><Link to={data ? '/frames' : '/auth'} search={{ channel: data?.channelId ?? undefined }}>Ver modelos <ArrowRight/></Link></Button></div>
        {data?.frames.length ? <div className="mini-models">{data.frames.slice(0,3).map(f => <Link to="/frames" search={{ channel: data?.channelId ?? undefined }} key={f.id}><img src={f.url} alt={f.name}/><span>{f.name}</span></Link>)}</div> : <Empty icon={Scan} title="Nenhum modelo salvo" description="Adicione uma moldura para manter sua identidade visual nas publicações."><Button variant="outline" asChild><Link to={data ? '/frames' : '/auth'} search={{ channel: data?.channelId ?? undefined }}><Plus/> Adicionar modelo</Link></Button></Empty>}
      </section>
    </div>
    {videos.some(v => v.status === 'published') && <PosterRail title="Publicados recentemente" link="/publications">{videos.filter(v => v.status==='published').slice(0,8).map(v => <article className="poster-item" key={v.id}><div className="poster-cover"><video src={v.url} muted preload="metadata"/><span className="poster-badge connected">{videoStatus[v.status]}</span></div><h3>{v.name}</h3></article>)}</PosterRail>}
  </WorkspaceShell>;
}
