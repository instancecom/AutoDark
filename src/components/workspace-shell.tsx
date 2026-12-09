import { useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useRouter } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { LayoutDashboard, Clapperboard, Scan, CalendarDays, Send, Settings, Zap, Menu, LogOut, ArrowUpRight, Instagram, Youtube, Music2, Clock, Plus, ArrowRight, Film, X, ChevronLeft, ChevronRight, Keyboard } from 'lucide-react';
import { useRef } from 'react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import type { WorkspaceData } from '@/lib/workspace';
import { needsRendering, projectQueue, queuedVideos, videoStatus } from '@/lib/queue';
const navigation = [
  { to: '/dashboard', label: 'Início', icon: LayoutDashboard },
  { to: '/frames', label: 'Modelos', icon: Scan },
  { to: '/videos', label: 'Vídeos', icon: Clapperboard },
  { to: '/schedule', label: 'Agendamento', icon: CalendarDays },
  { to: '/publications', label: 'Publicações', icon: Send },
  { to: '/settings', label: 'Configurações', icon: Settings },
] as const;
export function Brand() { return <div className="brand"><span className="brand-mark"><Zap size={21} fill="currentColor" /></span>AutoDark<span className="text-primary">.</span></div>; }
export function WorkspaceShell({ children, data }: { children: ReactNode; data?: WorkspaceData }) {
  const [open,setOpen] = useState(false);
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
      if (event.altKey && /^[1-6]$/.test(event.key)) {
        event.preventDefault();
        const destinations = ['/dashboard', '/frames', '/videos', '/schedule', '/publications', '/settings'] as const;
        const destination = destinations[Number(event.key) - 1];
        if (destination) void navigate({ to: destination });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [data, navigate]);
  return <div className="workspace">
    <header className="stream-header">
      <Link to={data ? '/dashboard' : '/'} aria-label="AutoDark início"><Brand /></Link>
      <nav className="stream-nav" aria-label="Navegação principal">
        <div className="stream-nav-group">
          <span className="stream-nav-label">Planejamento</span>
          {navigation.slice(0, 4).map(item => <Link key={item.to} to={data ? item.to : '/auth'} search={{ instagram: '' }} className={`stream-link ${path === item.to ? 'active' : ''}`}><item.icon size={17} strokeWidth={1.8}/><span>{item.label}</span></Link>)}
        </div>
        <div className="stream-nav-group">
          <span className="stream-nav-label">Acompanhamento</span>
          {navigation.slice(4, 5).map(item => <Link key={item.to} to={data ? item.to : '/auth'} search={{ instagram: '' }} className={`stream-link ${path === item.to ? 'active' : ''}`}><item.icon size={17} strokeWidth={1.8}/><span>{item.label}</span></Link>)}
        </div>
        <div className="stream-nav-group">
          <span className="stream-nav-label">Conta</span>
          {navigation.slice(5).map(item => <Link key={item.to} to={data ? item.to : '/auth'} search={{ instagram: '' }} className={`stream-link ${path === item.to ? 'active' : ''}`}><item.icon size={17} strokeWidth={1.8}/><span>{item.label}</span></Link>)}
        </div>
      </nav>
      <div className="flex items-center gap-2">
        {data ? <><Button variant="ghost" size="icon" title="Atalhos de teclado (Ctrl+/)" aria-label="Atalhos de teclado" onClick={() => setShortcutsOpen(true)}><Keyboard /></Button><Button variant="ghost" size="icon" title="Atualizar dados" aria-label="Atualizar dados" onClick={() => router.invalidate()}><Clock /></Button><Button variant="ghost" size="icon" title="Sair da conta" aria-label="Sair da conta" onClick={logout}><LogOut /></Button><span className="avatar" title={name}>{name.slice(0,2).toUpperCase()}</span></> : <Button size="sm" asChild><Link to="/auth">Entrar <ArrowUpRight /></Link></Button>}
        <Button className="mobile-menu" variant="ghost" size="icon" aria-label={open ? 'Fechar menu' : 'Abrir menu'} onClick={() => setOpen(!open)}>{open ? <X/> : <Menu/>}</Button>
      </div>
    </header>
    {shortcutsOpen && <div className="shortcut-backdrop" role="presentation" onClick={() => setShortcutsOpen(false)}><section className="shortcut-dialog" role="dialog" aria-modal="true" aria-labelledby="shortcut-title" onClick={(event) => event.stopPropagation()}><div className="section-title"><h2 id="shortcut-title">Atalhos de teclado</h2><Button variant="ghost" size="icon" aria-label="Fechar atalhos" onClick={() => setShortcutsOpen(false)}><X /></Button></div><p className="subtitle">Use Alt + número para navegar rapidamente.</p>{[['Alt + 1','Início'],['Alt + 2','Modelos'],['Alt + 3','Vídeos'],['Alt + 4','Agendamento'],['Alt + 5','Publicações'],['Alt + 6','Configurações'],['Ctrl + /','Abrir esta ajuda']].map(([key,label]) => <div className="shortcut-row" key={key}><span>{label}</span><kbd>{key}</kbd></div>)}</section></div>}
    {open && <nav className="mobile-navigation" aria-label="Menu mobile">{navigation.map(item => <Link key={item.to} to={data ? item.to : '/auth'} search={{ instagram: '' }} onClick={() => setOpen(false)} className={`nav-item ${path === item.to ? 'active' : ''}`}><item.icon size={18}/>{item.label}</Link>)}</nav>}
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
export function PosterRail({ title, children, link, empty }: { title: string; children: ReactNode; link: '/videos' | '/frames' | '/publications'; empty?: boolean }) {
  const rail = useRef<HTMLDivElement>(null);
  return <section className="rail-section"><div className="section-title"><h2>{title}</h2><div className="flex items-center gap-1"><Button variant="ghost" size="sm" asChild><Link to={link}>Ver todos <ArrowRight/></Link></Button>{!empty && <><Button variant="ghost" size="icon" aria-label={`Anterior ${title}`} onClick={() => rail.current?.scrollBy({ left: -500, behavior: 'smooth' })}><ChevronLeft/></Button><Button variant="ghost" size="icon" aria-label={`Próximo ${title}`} onClick={() => rail.current?.scrollBy({ left: 500, behavior: 'smooth' })}><ChevronRight/></Button></>}</div></div><div className={empty ? '' : 'poster-rail'} ref={rail}>{children}</div></section>;
}
export function FlowSteps({ current }: { current: number }) {
  return <nav className="flow-steps" aria-label="Fluxo de publicação">{[{ to:'/frames', name:'Modelo visual' }, { to:'/videos', name:'Vídeos e fila' }, { to:'/schedule', name:'Agendamento' }].map((s,i) => <Link to={s.to} key={s.to} className={current === i ? 'current' : ''}><span>0{i+1}</span>{s.name}{i<2 && <ArrowRight size={14}/>}</Link>)}</nav>;
}
export function Dashboard({ data }: { data?: WorkspaceData }) {
  const videos = data?.videos ?? []; const pubs = data?.publications ?? [];
  const queue = queuedVideos(videos); const ready = queue.filter(v => !needsRendering(v));
  const timezone = data?.profile?.timezone ?? 'America/Sao_Paulo';
  const projected = projectQueue(ready, data?.slots ?? [], timezone, new Date(), pubs.filter(p => p.status !== 'cancelled').map(p => p.scheduled_at));
  const last = projected.at(-1)?.at; const days = last ? Math.max(1,Math.ceil((last.getTime()-Date.now())/86400000)) : 0;
  const connected = data?.accounts.find(a => a.platform === 'instagram' && a.status === 'connected');
  return <WorkspaceShell {...(data ? {data} : {})}>
    <div className="dashboard-intro"><div><div className="eyebrow">SEU ESPAÇO DE CRIAÇÃO</div><h1>{data?.profile?.name ? `Olá, ${data.profile.name.split(' ')[0]}.` : 'Seu próximo conteúdo começa aqui.'}</h1><p className="subtitle">{data?.profile?.paused ? 'Sua programação está pausada.' : 'Sua biblioteca, seus modelos e suas próximas publicações.'}</p></div><Button asChild size="lg"><Link to={data ? '/videos' : '/auth'}><Plus/> Adicionar vídeos</Link></Button></div>
    <div className="overview-strip"><div><span className="eyebrow">NA FILA</span><strong>{queue.length.toString().padStart(2,'0')}<small>vídeos</small></strong></div><div><span className="eyebrow">AUTONOMIA ESTIMADA</span><strong>{days ? `${days} dias` : '—'}</strong><p>{data?.profile?.paused ? 'Programação pausada' : ready.length && days ? 'Conforme sua grade semanal' : 'Sem vídeos prontos e horários'}</p></div><div><span className="eyebrow">PUBLICADOS</span><strong>{pubs.filter(p => p.status === 'published').length.toString().padStart(2,'0')}</strong><p>Confirmados pelo Instagram</p></div><div><span className="eyebrow">INSTAGRAM</span><div className="connection-label"><Instagram size={19}/><span>{connected ? `@${connected.username ?? connected.provider_account_id}` : 'Não conectado'}</span></div><Button variant="link" size="sm" asChild><Link to={data ? '/settings' : '/auth'} search={{ instagram:'' }}>{connected ? 'Gerenciar conta' : 'Conectar conta'} <ArrowUpRight/></Link></Button></div></div>
    {queue.some(needsRendering) && <div className="notice"><Clock size={17}/>{queue.filter(needsRendering).length} vídeos aguardam renderização da moldura. O serviço de processamento ainda não está conectado.</div>}
    {(!connected || !data?.slots.length || !queue.length || pubs.some((p) => p.status === 'failed')) && <section className="dashboard-alerts"><div className="section-title"><h2>Pontos de atenção</h2><span className="eyebrow">AÇÕES RECOMENDADAS</span></div><div className="dashboard-alert-grid">{!connected && <Link to="/settings" className="dashboard-alert"><span className="alert-dot warning"/><span><strong>Conecte seu Instagram</strong><small>É necessário ter uma conta conectada para publicar.</small></span><ArrowRight size={16}/></Link>}{!data?.slots.length && <Link to="/schedule" className="dashboard-alert"><span className="alert-dot warning"/><span><strong>Configure sua grade semanal</strong><small>Defina os dias e horários de publicação.</small></span><ArrowRight size={16}/></Link>}{!queue.length && <Link to="/videos" className="dashboard-alert"><span className="alert-dot"/><span><strong>Adicione vídeos à fila</strong><small>Sua fila está vazia no momento.</small></span><ArrowRight size={16}/></Link>}{pubs.some((p) => p.status === 'failed') && <Link to="/publications" className="dashboard-alert"><span className="alert-dot danger"/><span><strong>{pubs.filter((p) => p.status === 'failed').length} publicação(ões) com falha</strong><small>Confira o histórico para entender o que aconteceu.</small></span><ArrowRight size={16}/></Link>}</div></section>}
    <FlowSteps current={queue.length ? 2 : data?.frames.length ? 1 : 0}/>
    <PosterRail title="Na sua fila" link="/videos" empty={!queue.length}>{queue.length ? queue.slice(0,12).map((v,i) => <article className="poster-item" key={v.id}><div className="poster-cover"><video src={v.url} preload="metadata" muted playsInline/><span className="poster-badge">{needsRendering(v) ? 'Aguardando renderização' : 'Na fila'}</span><span className="poster-index">{String(i+1).padStart(2,'0')}</span></div><h3>{v.name}</h3><p>{Math.round(v.duration)}s · Instagram Reels</p></article>) : <Empty title="Sua fila está vazia" description="Nenhum vídeo aguardando publicação."><Button variant="outline" asChild><Link to={data ? '/videos' : '/auth'}><Plus/> Adicionar vídeos</Link></Button></Empty>}</PosterRail>
    <div className="dashboard-bottom"><section><div className="section-title"><h2>Próximos horários</h2><Button variant="ghost" size="sm" asChild><Link to={data ? '/schedule' : '/auth'}>Ver agenda <ArrowRight/></Link></Button></div>{projected.some(p => p.at) ? projected.slice(0,4).map(p => <div className="activity-row" key={p.video.id}><div><strong>{p.video.name}</strong><p className="subtitle">{p.at?.toLocaleString('pt-BR',{timeZone:timezone,day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'})}</p></div><span className="status-pill">Estimado</span></div>) : <Empty icon={CalendarDays} title="Nenhum horário previsto" description="Sua grade aparece aqui quando houver horários e vídeos prontos."/>}</section><section><div className="section-title"><h2>Seus modelos</h2><Button variant="ghost" size="sm" asChild><Link to={data ? '/frames' : '/auth'}>Ver modelos <ArrowRight/></Link></Button></div>{data?.frames.length ? <div className="mini-models">{data.frames.slice(0,3).map(f => <Link to="/frames" key={f.id}><img src={f.url} alt={f.name}/><span>{f.name}</span></Link>)}</div> : <Empty icon={Scan} title="Sua identidade visual" description="Nenhum modelo salvo."><Button variant="outline" asChild><Link to={data ? '/frames' : '/auth'}><Plus/> Criar modelo</Link></Button></Empty>}</section></div>
    {videos.some(v => v.status === 'published') && <PosterRail title="Publicados recentemente" link="/publications">{videos.filter(v => v.status==='published').slice(0,8).map(v => <article className="poster-item" key={v.id}><div className="poster-cover"><video src={v.url} muted preload="metadata"/><span className="poster-badge connected">{videoStatus[v.status]}</span></div><h3>{v.name}</h3></article>)}</PosterRail>}
  </WorkspaceShell>;
}
