import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useRouter } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { LayoutDashboard, Clapperboard, Scan, CalendarDays, Send, Settings, BarChart3, Search, Bell, Zap, Menu, PanelsTopLeft, LogOut, ArrowUpRight, Instagram, Youtube, Music2, Clock, Plus, ArrowRight, Film, X, ChevronLeft, ChevronRight, Keyboard, ChevronDown, CheckCircle2, AlertTriangle, CalendarClock, MessageCircle, Sun, Moon, Mail, Bot, Workflow, Link2, Sparkles, Coins } from 'lucide-react';
import { useRef } from 'react';
import { CreditsSummary } from '@/components/credit-widgets';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import type { WorkspaceData } from '@/lib/workspace';
import { needsRendering, projectQueue, queuedVideos, videoStatus } from '@/lib/queue';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
const navigationGroups = [
  {
    section: 'Funções gerais',
    label: 'Geral',
    items: [
      { to: '/dashboard', label: 'Visão geral', icon: LayoutDashboard },
      { to: '/automations', label: 'Automações', icon: Workflow },
      { to: '/links', label: 'Encurtador de links', icon: Link2 },
      { to: '/schedule', label: 'Calendário geral', icon: CalendarDays },
      { to: '/studio', label: 'Estúdio de conteúdo', icon: Film },
      { to: '/ai-influencers', label: 'Influenciadores IA', icon: Sparkles },
      { to: '/credits', label: 'Créditos de IA', icon: Coins },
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
    label: 'YouTube',
    items: [{ to: '/youtube', label: 'Shorts e vídeos', icon: Youtube }],
  },
  {
    section: 'Redes',
    label: 'Telegram',
    items: [{ to: '/telegram', label: 'Grupos e publicações', icon: MessageCircle }],
  },
  {
    section: 'Redes',
    label: 'WhatsApp',
    items: [{ to: '/whatsapp', label: 'Central do WhatsApp', icon: MessageCircle }],
  },
  {
    section: 'Redes',
    label: 'E-mail',
    items: [{ to: '/email-campaigns', label: 'Campanhas', icon: Mail }],
  },
  {
    section: 'Redes',
    label: 'Chatbot',
    items: [{ to: '/chatbots', label: 'Atendimento com IA', icon: Bot }],
  },
  {
    section: 'Configurações',
    label: 'Configurações',
    items: [{ to: '/settings', label: 'Configurações', icon: Settings }],
  },
] as const;
const navigation = navigationGroups.flatMap((group) => group.items);

export function OverviewTabs({ active }: { active: 'dashboard' | 'reports' | 'organization' }) {
  const tabs = [
    { id: 'dashboard', label: 'Painel', to: '/dashboard', icon: LayoutDashboard },
    { id: 'reports', label: 'Relatórios', to: '/reports', icon: BarChart3 },
    { id: 'organization', label: 'Organização', to: '/organization', icon: PanelsTopLeft },
  ] as const;
  return <nav aria-label="Áreas da visão geral" className="mb-6 flex gap-2 overflow-x-auto border-b border-border pb-3">{tabs.map(tab => <Link key={tab.id} to={tab.to} className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-sm transition-colors ${active === tab.id ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:text-foreground'}`}><tab.icon size={16}/>{tab.label}</Link>)}</nav>;
}
export function Brand() { return <img className="brand-logo" src="/autodark-logo.png" alt="AutoDark — Crie. Agende. Publique. Automaticamente." />; }
export function WorkspaceShell({ children, data }: { children: ReactNode; data?: WorkspaceData }) {
  const [open,setOpen] = useState(false);
  const [theme,setTheme] = useState<'dark' | 'light'>('dark');
  const toggleTheme = () => setTheme(current => current === 'dark' ? 'light' : 'dark');
  useEffect(() => {
    if (window.localStorage.getItem('autodark-theme') === 'light') setTheme('light');
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle('light', theme === 'light');
    document.documentElement.classList.toggle('dark', theme === 'dark');
    document.documentElement.style.colorScheme = theme;
    window.localStorage.setItem('autodark-theme', theme);
  }, [theme]);
  const [expandedGroups,setExpandedGroups] = useState<string[]>([]);
  const [shortcutsOpen,setShortcutsOpen] = useState(false);
  const [searchOpen,setSearchOpen] = useState(false);
  const [searchTerm,setSearchTerm] = useState('');
  const [searchResults,setSearchResults] = useState<Array<{label:string;detail:string;to:string}>>([]);
  const [notificationsOpen,setNotificationsOpen] = useState(false);
  const [creditBalance,setCreditBalance] = useState<number|null>(null);
  useEffect(() => {
    if (!data?.userId) { setCreditBalance(null); return; }
    let active = true;
    const loadCredits = async () => {
      const {data: wallet,error} = await supabase.rpc("get_my_api_credits" as any);
      if (active && !error && wallet) setCreditBalance(Number((wallet as any).balance ?? 0));
    };
    void loadCredits();
    const refresh = () => { void loadCredits(); };
    window.addEventListener("focus",refresh);
    window.addEventListener("autodark:credits-updated",refresh);
    const timer = window.setInterval(refresh,30000);
    return () => { active = false; window.removeEventListener("focus",refresh); window.removeEventListener("autodark:credits-updated",refresh); window.clearInterval(timer); };
  },[data?.userId]);
  const [notifications,setNotifications] = useState<Array<{id:string;title:string;detail:string;date:string;to:string}>>([]);
  const path = useLocation().pathname;
  const navigate = useNavigate(); const qc = useQueryClient(); const router = useRouter();
  useEffect(() => {
    if (!data?.userId || !searchOpen || searchTerm.trim().length < 2) { setSearchResults([]); return; }
    let active = true; const term = searchTerm.trim();
    void Promise.all([
      supabase.from("videos" as any).select("id,name").eq("user_id",data.userId).ilike("name","%"+term+"%").limit(5),
      supabase.from("telegram_destinations" as any).select("id,title").eq("user_id",data.userId).ilike("title","%"+term+"%").limit(5),
      supabase.from("email_contacts" as any).select("id,email,first_name").eq("user_id",data.userId).or("email.ilike.%"+term+"%,first_name.ilike.%"+term+"%").limit(5),
      supabase.from("email_campaigns" as any).select("id,name,subject").eq("user_id",data.userId).or("name.ilike.%"+term+"%,subject.ilike.%"+term+"%").limit(5),
    ]).then(([videos,telegram,contacts,campaigns]) => { if (!active) return; setSearchResults([
      ...(videos.data??[]).map((v:any)=>({label:v.name,detail:"Vídeo do Instagram",to:"/videos"})),
      ...(telegram.data??[]).map((v:any)=>({label:v.title,detail:"Grupo ou canal do Telegram",to:"/telegram"})),
      ...(contacts.data??[]).map((v:any)=>({label:v.first_name||v.email,detail:v.email,to:"/email-campaigns"})),
      ...(campaigns.data??[]).map((v:any)=>({label:v.name,detail:v.subject,to:"/email-campaigns"})),
    ]); });
    return () => { active = false; };
  }, [data?.userId,searchOpen,searchTerm]);
  useEffect(() => {
    if (!data?.userId) return; let active = true;
    void Promise.all([
      supabase.from("publications" as any).select("id,status,scheduled_at,created_at").eq("user_id",data.userId).in("status",["failed","waiting","processing"]).order("scheduled_at",{ascending:true}).limit(10),
      supabase.from("telegram_publications" as any).select("id,status,scheduled_at,error").eq("user_id",data.userId).in("status",["failed","queued","processing"]).order("scheduled_at",{ascending:true}).limit(10),
      supabase.from("email_campaigns" as any).select("id,name,status,updated_at").eq("user_id",data.userId).in("status",["failed","sending","sent"]).order("updated_at",{ascending:false}).limit(10),
    ]).then(([ig,tg,email]) => { if (!active) return; setNotifications([
      ...(ig.data??[]).map((v:any)=>({id:"ig-"+v.id,title:v.status==="failed"?"Publicação do Instagram com falha":v.status==="processing"?"Publicação do Instagram em andamento":"Publicação do Instagram agendada",detail:v.status==="failed"?"Verifique o conteúdo e tente novamente.":v.status==="processing"?"O conteúdo está sendo processado.":"Previsão: "+new Date(v.scheduled_at).toLocaleString("pt-BR"),date:v.scheduled_at??v.created_at,to:"/publications"})),
      ...(tg.data??[]).map((v:any)=>({id:"tg-"+v.id,title:v.status==="failed"?"Mensagem do Telegram com falha":v.status==="processing"?"Mensagem do Telegram em envio":"Mensagem do Telegram agendada",detail:v.status==="failed"?(v.error||"Verifique o destino e tente novamente."):v.status==="processing"?"O envio está em andamento.":"Previsão: "+new Date(v.scheduled_at).toLocaleString("pt-BR"),date:v.scheduled_at,to:"/telegram"})),
      ...(email.data??[]).map((v:any)=>({id:"email-"+v.id,title:v.status==="failed"?"Campanha de e-mail com falha":v.status==="sending"?"Campanha de e-mail em andamento":"Campanha de e-mail enviada",detail:v.name,date:v.updated_at,to:"/email-campaigns"})),
    ].sort((a,b)=>new Date(b.date).getTime()-new Date(a.date).getTime()).slice(0,20)); });
    return () => { active = false; };
  }, [data?.userId]);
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
      if (event.altKey && /^[1-9]$/.test(event.key)) {
        event.preventDefault();
        const destinations = ['/dashboard', '/frames', '/videos', '/publications', '/telegram', '/schedule', '/studio', '/settings', '/whatsapp'] as const;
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
          const isNetwork = group.label === 'Instagram' || group.label === 'YouTube' || group.label === 'Telegram' || group.label === 'WhatsApp' || group.label === 'E-mail' || group.label === 'Chatbot';
          const isActive = group.items.some(item => path === item.to);
          const expanded = expandedGroups.includes(group.label) || isActive;
          return <div className="nav-section" key={group.label}>
            {navigationGroups[index - 1]?.section !== group.section && <span className="stream-nav-label">{group.section}</span>}
            {!isNetwork ? <div className="stream-nav-group">{group.items.map(item => <Link key={item.to} to={data ? item.to : '/auth'} search={{ channel: data?.channelId ?? undefined }} className={`stream-link ${path === item.to ? 'active' : ''}`}><item.icon size={17} strokeWidth={1.8}/><span>{item.label}</span></Link>)}</div> : <div className={`stream-nav-group network-nav-group ${isActive ? 'has-active' : ''}`}>
              <button type="button" className={`network-nav-trigger ${isActive ? 'active' : ''}`} aria-expanded={expanded} onClick={() => setExpandedGroups(current => expanded ? current.filter(label => label !== group.label) : [...current, group.label])}>
                {group.label === 'Instagram' ? <Instagram size={18}/> : group.label === 'YouTube' ? <Youtube size={18}/> : group.label === 'Telegram' || group.label === 'WhatsApp' ? <MessageCircle size={18}/> : group.label === 'Chatbot' ? <Bot size={18}/> : <Mail size={18}/>}<span>{group.label}</span><ChevronDown size={15} className={expanded ? 'rotated' : ''}/>
              </button>
              {expanded && <div className="network-nav-panel">{group.items.map(item => <Link key={item.to} to={data ? item.to : '/auth'} search={{ channel: data?.channelId ?? undefined }} className={`stream-link ${path === item.to ? 'active' : ''}`}><item.icon size={16} strokeWidth={1.8}/><span>{item.label}</span></Link>)}</div>}
            </div>}
          </div>;
        })}
      </nav>
      <div className="header-actions flex items-center gap-2">
        {data ? <><Button asChild variant="outline" size="sm" className="hidden sm:inline-flex"><Link to="/credits"><Coins size={15}/><span className="tabular-nums">{creditBalance===null?"Créditos":creditBalance.toLocaleString("pt-BR",{maximumFractionDigits:0})}</span></Link></Button><Button variant="ghost" size="icon" title="Busca global" aria-label="Busca global" onClick={() => { setSearchOpen(true); setNotificationsOpen(false); }}><Search /></Button><Button variant="ghost" size="icon" title="Notificações" aria-label="Notificações" onClick={() => { setNotificationsOpen(v => !v); setSearchOpen(false); }} className="relative"><Bell />{notifications.length>0&&<span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-destructive"/>}</Button><Button variant="ghost" size="icon" title={theme === 'dark' ? 'Ativar modo claro' : 'Ativar modo escuro'} aria-label={theme === 'dark' ? 'Ativar modo claro' : 'Ativar modo escuro'} onClick={toggleTheme}>{theme === 'dark' ? <Sun /> : <Moon />}</Button><Button variant="ghost" size="icon" title="Atalhos de teclado (Ctrl+/)" aria-label="Atalhos de teclado" onClick={() => setShortcutsOpen(true)}><Keyboard /></Button><Button variant="ghost" size="icon" title="Atualizar dados" aria-label="Atualizar dados" onClick={() => { void qc.invalidateQueries({ queryKey: ["workspace"] }); void router.invalidate(); }}><Clock /></Button><Button variant="ghost" size="icon" title="Sair da conta" aria-label="Sair da conta" onClick={logout}><LogOut /></Button><span className="avatar" title={name}>{name.slice(0,2).toUpperCase()}</span></> : <Button size="sm" asChild><Link to="/auth">Entrar <ArrowUpRight /></Link></Button>}
      </div>
      <Button className="mobile-menu" variant="ghost" size="icon" aria-label={open ? 'Fechar menu' : 'Abrir menu'} onClick={() => setOpen(!open)}>{open ? <X/> : <Menu/>}</Button>
    </header>
    {searchOpen && <div className="shortcut-backdrop" role="presentation" onClick={() => setSearchOpen(false)}><section className="shortcut-dialog w-full max-w-2xl" role="dialog" aria-modal="true" aria-label="Busca global" onClick={event=>event.stopPropagation()}><div className="flex items-center gap-2"><Search size={18}/><input autoFocus className="min-w-0 flex-1 bg-transparent outline-none" value={searchTerm} onChange={event=>setSearchTerm(event.target.value)} placeholder="Buscar vídeos, grupos, contatos e campanhas…"/><Button variant="ghost" size="icon" aria-label="Fechar busca" onClick={()=>setSearchOpen(false)}><X/></Button></div><div className="mt-4 divide-y">{searchTerm.trim().length<2?<p className="py-5 text-sm text-muted-foreground">Digite pelo menos 2 caracteres.</p>:searchResults.length===0?<p className="py-5 text-sm text-muted-foreground">Nenhum resultado encontrado.</p>:searchResults.map((item,index)=><button type="button" key={index} className="w-full py-3 text-left hover:bg-muted/50 rounded-md px-2" onClick={()=>{setSearchOpen(false);void navigate({to:item.to as any});}}><strong className="block text-sm">{item.label}</strong><span className="text-xs text-muted-foreground">{item.detail}</span></button>)}</div></section></div>}
    {notificationsOpen && <div className="fixed right-4 top-20 z-50 w-[min(92vw,390px)] rounded-xl border bg-card p-4 shadow-xl"><div className="flex items-center justify-between"><h2 className="font-semibold">Notificações</h2><Button variant="ghost" size="icon" aria-label="Fechar notificações" onClick={()=>setNotificationsOpen(false)}><X size={16}/></Button></div>{notifications.length===0?<p className="py-6 text-sm text-muted-foreground">Tudo em ordem. Não há alertas recentes.</p>:<div className="mt-2 divide-y">{notifications.map(item=><button type="button" key={item.id} className="w-full py-3 text-left" onClick={()=>{setNotificationsOpen(false);void navigate({to:item.to as any});}}><strong className="block text-sm">{item.title}</strong><span className="block text-xs text-muted-foreground">{item.detail}</span><span className="text-[11px] text-muted-foreground">{new Date(item.date).toLocaleString("pt-BR")}</span></button>)}</div>}</div>}
    {shortcutsOpen && <div className="shortcut-backdrop" role="presentation" onClick={() => setShortcutsOpen(false)}><section className="shortcut-dialog" role="dialog" aria-modal="true" aria-labelledby="shortcut-title" onClick={(event) => event.stopPropagation()}><div className="section-title"><h2 id="shortcut-title">Atalhos de teclado</h2><Button variant="ghost" size="icon" aria-label="Fechar atalhos" onClick={() => setShortcutsOpen(false)}><X /></Button></div><p className="subtitle">Use Alt + número para navegar rapidamente.</p>{[['Alt + 1','Visão geral'],['Alt + 2','Modelos visuais'],['Alt + 3','Vídeos'],['Alt + 4','Publicações do Instagram'],['Alt + 5','Grupos e publicações do Telegram'],['Alt + 6','Calendário geral'],['Alt + 7','Estúdio de conteúdo'],['Alt + 8','Configurações'],['Alt + 9','WhatsApp'],['Ctrl + /','Abrir esta ajuda']].map(([key,label]) => <div className="shortcut-row" key={key}><span>{label}</span><kbd>{key}</kbd></div>)}</section></div>}
    {open && <nav className="mobile-navigation" aria-label="Menu mobile">
      {data?.accounts.some((account) => account.platform === 'instagram') && <div className="mobile-menu-account"><span className="stream-nav-label">Conta do Instagram</span><label className="channel-switcher" aria-label="Canal ativo"><Instagram size={16}/><select value={data.channelId ?? ''} onChange={(event) => { const value = event.target.value; window.location.assign(value === '__add' ? '/settings' : `${path}?channel=${encodeURIComponent(value)}`); }}><option value="" disabled>Selecione um canal</option>{data.accounts.filter((account) => account.platform === 'instagram').map((account) => <option key={account.id} value={account.id}>@{account.username ?? account.provider_account_id}{account.status !== 'connected' ? ' · desconectada' : ''}</option>)}<option value="__add">+ Adicionar conta</option></select></label></div>}
      {navigationGroups.map((group, index) => {
        const isNetwork = group.label === 'Instagram' || group.label === 'YouTube' || group.label === 'Telegram' || group.label === 'WhatsApp' || group.label === 'E-mail';
        const isActive = group.items.some(item => path === item.to);
        const expanded = expandedGroups.includes(group.label) || isActive;
        return <div className="mobile-nav-section" key={group.label}>
          {navigationGroups[index - 1]?.section !== group.section && <span className="stream-nav-label">{group.section}</span>}
          {!isNetwork ? <div className="mobile-nav-group">{group.items.map(item => <Link key={item.to} to={data ? item.to : '/auth'} search={{ channel: data?.channelId ?? undefined }} onClick={() => setOpen(false)} className={`nav-item ${path === item.to ? 'active' : ''}`}><item.icon size={18}/>{item.label}</Link>)}</div> : <div className="mobile-nav-group network-mobile-group">
            <button type="button" className={`network-nav-trigger ${isActive ? 'active' : ''}`} aria-expanded={expanded} onClick={() => setExpandedGroups(current => expanded ? current.filter(label => label !== group.label) : [...current, group.label])}>
              {group.label === 'Instagram' ? <Instagram size={18}/> : group.label === 'YouTube' ? <Youtube size={18}/> : group.label === 'E-mail' ? <Mail size={18}/> : <MessageCircle size={18}/>}<span>{group.label}</span><ChevronDown size={15} className={expanded ? 'rotated' : ''}/>
            </button>
            {expanded && <div className="network-nav-panel">{group.items.map(item => <Link key={item.to} to={data ? item.to : '/auth'} search={{ channel: data?.channelId ?? undefined }} onClick={() => setOpen(false)} className={`nav-item ${path === item.to ? 'active' : ''}`}><item.icon size={17}/>{item.label}</Link>)}</div>}
          </div>}
        </div>;
      })}
      {data && <div className="mobile-menu-tools"><Button asChild variant="outline" size="sm"><Link to="/credits"><Coins size={16}/> {creditBalance===null?"Créditos":creditBalance.toLocaleString("pt-BR",{maximumFractionDigits:0})+" créditos disponíveis"}</Link></Button><div className="mobile-menu-profile"><span className="avatar">{name.slice(0,2).toUpperCase()}</span><strong>{name}</strong></div><Button variant="outline" size="sm" onClick={toggleTheme}>{theme === 'dark' ? <Sun size={16}/> : <Moon size={16}/>} {theme === 'dark' ? 'Modo claro' : 'Modo escuro'}</Button><Button variant="outline" size="sm" onClick={() => { setShortcutsOpen(true); setOpen(false); }}><Keyboard size={16}/> Atalhos</Button><Button variant="outline" size="sm" onClick={() => { void qc.invalidateQueries({ queryKey: ["workspace"] }); void router.invalidate(); setOpen(false); }}><Clock size={16}/> Atualizar</Button><Button variant="outline" size="sm" onClick={logout}><LogOut size={16}/> Sair</Button></div>}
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
  const [analyticsRange, setAnalyticsRange] = useState<7 | 30 | 90>(30);
  const [networkOverview, setNetworkOverview] = useState({
    instagramPublications: [] as { id: string; status: string; created_at?: string }[],
    telegramDestinations: [] as { id: string; status: string; title?: string }[],
    telegramPublications: [] as { id: string; status: string; created_at?: string }[],
    loaded: false,
    error: false,
  });

  useEffect(() => {
    if (!data?.userId) return;
    let active = true;
    void Promise.all([
      supabase.from("publications" as any).select("id,status,created_at").eq("user_id", data.userId),
      supabase.from("telegram_destinations" as any).select("id,status,title").eq("user_id", data.userId),
      supabase.from("telegram_publications" as any).select("id,status,created_at").eq("user_id", data.userId),
    ]).then(([instagramPubs, telegramDestinations, telegramPubs]) => {
      if (!active) return;
      const hasError = Boolean(instagramPubs.error || telegramDestinations.error || telegramPubs.error);
      setNetworkOverview({
        instagramPublications: (instagramPubs.data ?? []) as { id: string; status: string; created_at?: string }[],
        telegramDestinations: (telegramDestinations.data ?? []) as { id: string; status: string; title?: string }[],
        telegramPublications: (telegramPubs.data ?? []) as { id: string; status: string; created_at?: string }[],
        loaded: true,
        error: hasError,
      });
    }).catch(() => {
      if (active) setNetworkOverview(current => ({ ...current, loaded: true, error: true }));
    });
    return () => { active = false; };
  }, [data?.userId]);

  const [emailOverview, setEmailOverview] = useState({ campaigns: 0, scheduled: 0, delivered: 0, opened: 0, clicked: 0, nextScheduledAt: null as string | null, loaded: false });
  useEffect(() => {
    if (!data?.userId) return;
    let active = true;
    void supabase.from("email_campaigns" as any).select("id,status,scheduled_at,delivered_count,opened_count,clicked_count").eq("user_id", data.userId)
      .then(({ data: rows, error }) => {
        if (!active) return;
        if (error) { setEmailOverview(current => ({ ...current, loaded: true })); return; }
        const campaigns = (rows ?? []) as { id: string; status: string; scheduled_at: string | null; delivered_count: number; opened_count: number; clicked_count: number }[];
        const future = campaigns.filter(item => item.status === "scheduled" && item.scheduled_at && new Date(item.scheduled_at).getTime() > Date.now()).sort((a,b) => new Date(a.scheduled_at!).getTime() - new Date(b.scheduled_at!).getTime())[0];
        setEmailOverview({ campaigns: campaigns.length, scheduled: campaigns.filter(item => item.status === "scheduled").length,
          delivered: campaigns.reduce((sum,item) => sum + (item.delivered_count ?? 0),0),
          opened: campaigns.reduce((sum,item) => sum + (item.opened_count ?? 0),0),
          clicked: campaigns.reduce((sum,item) => sum + (item.clicked_count ?? 0),0),
          nextScheduledAt: future?.scheduled_at ?? null, loaded: true });
      });
    return () => { active = false; };
  }, [data?.userId]);

  const instagramAccounts = data?.accounts.filter(account => account.platform === 'instagram') ?? [];
  const connectedInstagramAccounts = instagramAccounts.filter(account => account.status === 'connected').length;
  const instagramPending = networkOverview.instagramPublications.filter(item => ['queued', 'scheduled', 'pending', 'processing'].includes(item.status)).length;
  const instagramPublished = networkOverview.instagramPublications.filter(item => item.status === 'published').length;
  const instagramFailed = networkOverview.instagramPublications.filter(item => item.status === 'failed').length;
  const telegramPending = networkOverview.telegramPublications.filter(item => ['queued', 'processing'].includes(item.status)).length;
  const telegramPublished = networkOverview.telegramPublications.filter(item => item.status === 'published').length;
  const telegramFailed = networkOverview.telegramPublications.filter(item => item.status === 'failed').length;
  const telegramDestinations = networkOverview.telegramDestinations.length;
  const totalPending = instagramPending + telegramPending;
  const totalPublished = instagramPublished + telegramPublished;
  const totalFailed = instagramFailed + telegramFailed;
  const totalInstagramAccounts = instagramAccounts.length;
  const hasInstagram = connectedInstagramAccounts > 0;
  const hasTelegramDestinations = telegramDestinations > 0;
  const firstName = data?.profile?.name?.split(' ')[0];
  const activityRows = [
    ...networkOverview.instagramPublications.map(item => ({ ...item, network: 'Instagram' as const, time: item.created_at ? new Date(item.created_at).getTime() : 0 })),
    ...networkOverview.telegramPublications.map(item => ({ ...item, network: 'Telegram' as const, time: item.created_at ? new Date(item.created_at).getTime() : 0 })),
  ].sort((a, b) => b.time - a.time).slice(0, 5);
  const statusLabel = (status: string) => status === 'published' ? 'Publicada' : status === 'failed' ? 'Com falha' : status === 'cancelled' ? 'Cancelada' : 'Pendente';

  const analytics = useMemo(() => {
    const now = new Date();
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - analyticsRange + 1);
    const inRange = (item: { created_at?: string }) => {
      if (!item.created_at) return false;
      const date = new Date(item.created_at);
      return !Number.isNaN(date.getTime()) && date >= start && date <= now;
    };
    const instagram = networkOverview.instagramPublications.filter(inRange);
    const telegram = networkOverview.telegramPublications.filter(inRange);
    const days = Array.from({ length: analyticsRange }, (_, index) => {
      const date = new Date(start);
      date.setDate(start.getDate() + index);
      const key = date.toISOString().slice(0, 10);
      const count = (items: typeof instagram) => items.filter(item => item.created_at?.slice(0, 10) === key).length;
      return {
        date: key,
        label: date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }),
        instagram: count(instagram),
        telegram: count(telegram),
      };
    });
    const countStatus = (items: typeof instagram, status: string) => items.filter(item => item.status === status).length;
    return {
      days,
      total: instagram.length + telegram.length,
      networks: [
        { network: 'Instagram', published: countStatus(instagram, 'published'), pending: instagram.filter(item => ['queued', 'scheduled', 'pending', 'processing'].includes(item.status)).length, failed: countStatus(instagram, 'failed') },
        { network: 'Telegram', published: countStatus(telegram, 'published'), pending: telegram.filter(item => ['queued', 'processing'].includes(item.status)).length, failed: countStatus(telegram, 'failed') },
      ],
    };
  }, [analyticsRange, networkOverview.instagramPublications, networkOverview.telegramPublications]);

  return <WorkspaceShell {...(data ? {data} : {})}>
    <div className="page"><OverviewTabs active="dashboard" /></div>
    <section className="ops-welcome">
      <div className="ops-welcome-copy">
        <span className="eyebrow">PAINEL DE OPERAÇÕES</span>
        <h1>{firstName ? `Olá, ${firstName}.` : 'Sua operação, em um só lugar.'}</h1>
        <p>Veja a situação das suas redes, acompanhe publicações e identifique rapidamente o que precisa de atenção.</p>
      </div>
      <div className="ops-welcome-actions">
        <Button asChild size="lg"><Link to={data ? '/settings' : '/auth'} search={{ channel: data?.channelId ?? undefined }}><Settings/> Configurar integrações</Link></Button>
        <Button asChild variant="outline" size="lg"><Link to={data ? '/schedule' : '/auth'} search={{ channel: data?.channelId ?? undefined }}><CalendarDays/> Ver agenda</Link></Button>
      </div>
    </section>

    {data?.userId && <div className="page"><CreditsSummary userId={data.userId}/></div>}

    <section className="ops-metrics" aria-label="Indicadores gerais">
      <article className="ops-metric">
        <div className="ops-metric-top"><span>Contas Instagram conectadas</span><span className="ops-metric-icon"><Instagram size={17}/></span></div>
        <strong>{networkOverview.loaded ? connectedInstagramAccounts : '—'}</strong>
        <small>{totalInstagramAccounts} conta(s) cadastrada(s)</small>
      </article>
      <article className="ops-metric">
        <div className="ops-metric-top"><span>Publicações pendentes</span><span className="ops-metric-icon"><CalendarClock size={17}/></span></div>
        <strong>{networkOverview.loaded ? totalPending : '—'}</strong>
        <small>Instagram + fila manual do Telegram</small>
      </article>
      <article className="ops-metric">
        <div className="ops-metric-top"><span>Publicações realizadas</span><span className="ops-metric-icon"><CheckCircle2 size={17}/></span></div>
        <strong>{networkOverview.loaded ? totalPublished : '—'}</strong>
        <small>Total registrado nas redes integradas</small>
      </article>
      <article className="ops-metric">
        <div className="ops-metric-top"><span>Publicações com falha</span><span className="ops-metric-icon"><AlertTriangle size={17}/></span></div>
        <strong>{networkOverview.loaded ? totalFailed : '—'}</strong>
        <small>{totalFailed ? 'Verifique os itens que precisam de atenção' : 'Nenhuma falha registrada'}</small>
      </article>
    </section>

    <section className="ops-section">
      <div className="ops-section-heading">
        <div><span className="eyebrow">STATUS DAS INTEGRAÇÕES</span><h2>Suas redes sociais</h2><p>Conexão e atividade de cada plataforma, sem precisar abrir cada menu.</p></div>
        {networkOverview.loaded && <span className={`ops-count ${totalFailed ? 'has-attention' : ''}`}>{totalFailed ? `${totalFailed} falha(s)` : 'Sem falhas'}</span>}
      </div>
      <div className="network-status-list">
        <article className="network-status-card">
          <div className="network-status-main">
            <span className="network-status-icon instagram"><Instagram size={21}/></span>
            <div className="network-status-title"><strong>Instagram</strong><span>{connectedInstagramAccounts} de {totalInstagramAccounts} conta(s) conectada(s)</span></div>
            <span className={`network-status-pill ${hasInstagram ? 'is-online' : 'is-offline'}`}><i/>{hasInstagram ? 'Conectado' : 'Não conectado'}</span>
          </div>
          <div className="network-status-metrics">
            <div><strong>{networkOverview.loaded ? instagramPending : '—'}</strong><span>Pendentes</span></div>
            <div><strong>{networkOverview.loaded ? instagramPublished : '—'}</strong><span>Publicadas</span></div>
            <div><strong>{networkOverview.loaded ? instagramFailed : '—'}</strong><span>Com falha</span></div>
          </div>
        </article>
        <article className="network-status-card">
          <div className="network-status-main">
            <span className="network-status-icon telegram"><MessageCircle size={21}/></span>
            <div className="network-status-title"><strong>Telegram</strong><span>{telegramDestinations} grupo(s) ou canal(is) cadastrado(s)</span></div>
            <span className={`network-status-pill ${hasTelegramDestinations ? 'is-manual' : 'is-offline'}`}><i/>{hasTelegramDestinations ? 'Gerenciamento manual' : 'Sem destinos'}</span>
          </div>
          <div className="network-status-metrics">
            <div><strong>{networkOverview.loaded ? telegramPending : '—'}</strong><span>Na fila manual</span></div>
            <div><strong>{networkOverview.loaded ? telegramPublished : '—'}</strong><span>Registradas como enviadas</span></div>
            <div><strong>{networkOverview.loaded ? telegramFailed : '—'}</strong><span>Com falha</span></div>
          </div>
          <p className="network-status-note">O Telegram está em modo manual. Os itens na fila não são enviados automaticamente pelo AutoDark.</p>
        </article>
        <article className="network-status-card is-upcoming">
          <div className="network-status-main">
            <span className="network-status-icon tiktok"><Music2 size={21}/></span>
            <div className="network-status-title"><strong>TikTok</strong><span>Integração ainda não disponível</span></div>
            <span className="network-status-pill is-upcoming-pill">Em breve</span>
          </div>
        </article>
        <article className="network-status-card is-upcoming">
          <div className="network-status-main">
            <span className="network-status-icon youtube"><Youtube size={21}/></span>
            <div className="network-status-title"><strong>YouTube Shorts</strong><span>Integração ainda não disponível</span></div>
            <span className="network-status-pill is-upcoming-pill">Em breve</span>
          </div>
        </article>
      </div>
      {!networkOverview.loaded && <p className="subtitle">Carregando os indicadores das redes…</p>}
      {networkOverview.error && <p className="network-status-note">Alguns indicadores não puderam ser carregados. Atualize o painel para tentar novamente.</p>}
    </section>

    <section className="ops-section">
      <div className="ops-section-heading analytics-heading">
        <div><span className="eyebrow">ANÁLISE DE OPERAÇÃO</span><h2>Evolução das publicações</h2><p>Acompanhe o volume de registros criados em cada rede no período.</p></div>
        <div className="analytics-range" role="group" aria-label="Período dos gráficos">
          {[7, 30, 90].map(days => <button key={days} type="button" className={analyticsRange === days ? 'active' : ''} onClick={() => setAnalyticsRange(days as 7 | 30 | 90)}>{days} dias</button>)}
        </div>
      </div>
      <div className="analytics-summary"><strong>{networkOverview.loaded ? analytics.total : '—'}</strong><span>registros no período selecionado</span></div>
      <div className="analytics-chart-card">
        {networkOverview.loaded ? <ResponsiveContainer width="100%" height={270}>
          <AreaChart data={analytics.days} margin={{ top: 12, right: 12, left: -18, bottom: 0 }}>
            <defs>
              <linearGradient id="instagramFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#d85b91" stopOpacity={0.28}/><stop offset="95%" stopColor="#d85b91" stopOpacity={0.02}/></linearGradient>
              <linearGradient id="telegramFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#279bd6" stopOpacity={0.24}/><stop offset="95%" stopColor="#279bd6" stopOpacity={0.02}/></linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))"/>
            <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={22} tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 10 }}/>
            <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={34} tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 10 }}/>
            <Tooltip contentStyle={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 10, fontSize: 12 }}/>
            <Legend/>
            <Area type="monotone" dataKey="instagram" name="Instagram" stroke="#d85b91" strokeWidth={2} fill="url(#instagramFill)" activeDot={{ r: 4 }}/>
            <Area type="monotone" dataKey="telegram" name="Telegram" stroke="#279bd6" strokeWidth={2} fill="url(#telegramFill)" activeDot={{ r: 4 }}/>
          </AreaChart>
        </ResponsiveContainer> : <div className="analytics-empty">Carregando dados do período…</div>}
      </div>
    </section>

    <section className="ops-section">
      <div className="ops-section-heading"><div><span className="eyebrow">COMPARATIVO</span><h2>Situação por rede</h2><p>Compare publicações concluídas, pendentes e com falha no mesmo período.</p></div></div>
      <div className="analytics-chart-card analytics-bar-card">
        {networkOverview.loaded ? <ResponsiveContainer width="100%" height={250}>
          <BarChart data={analytics.networks} margin={{ top: 12, right: 12, left: -18, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))"/>
            <XAxis dataKey="network" tickLine={false} axisLine={false} tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }}/>
            <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={34} tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 10 }}/>
            <Tooltip contentStyle={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 10, fontSize: 12 }}/>
            <Legend/>
            <Bar dataKey="published" name="Concluídas / enviadas" fill="hsl(var(--success))" radius={[5,5,0,0]}/>
            <Bar dataKey="pending" name="Pendentes / fila" fill="hsl(var(--primary))" radius={[5,5,0,0]}/>
            <Bar dataKey="failed" name="Com falha" fill="hsl(var(--destructive))" radius={[5,5,0,0]}/>
          </BarChart>
        </ResponsiveContainer> : <div className="analytics-empty">Carregando comparativo…</div>}
      </div>
      <p className="network-status-note">O Telegram permanece como gerenciamento manual: os registros na fila não são enviados automaticamente pelo AutoDark.</p>
    </section>

    <section className="ops-section">
      <div className="ops-section-heading"><div><span className="eyebrow">MARKETING</span><h2>Campanhas de e-mail</h2><p>Resumo dos envios e do engajamento da sua própria audiência.</p></div><Button asChild size="sm" variant="outline"><Link to="/email-campaigns">Abrir campanhas <ArrowRight/></Link></Button></div>
      <div className="ops-metrics">
        <article className="ops-metric"><div className="ops-metric-top"><span>Campanhas criadas</span><span className="ops-metric-icon"><Mail size={17}/></span></div><strong>{emailOverview.loaded ? emailOverview.campaigns : '—'}</strong><small>Rascunhos, agendadas e enviadas</small></article>
        <article className="ops-metric"><div className="ops-metric-top"><span>Envios agendados</span><span className="ops-metric-icon"><CalendarClock size={17}/></span></div><strong>{emailOverview.loaded ? emailOverview.scheduled : '—'}</strong><small>{emailOverview.nextScheduledAt ? `Próximo: ${new Date(emailOverview.nextScheduledAt).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'})}` : 'Nenhum envio futuro'}</small></article>
        <article className="ops-metric"><div className="ops-metric-top"><span>E-mails entregues</span><span className="ops-metric-icon"><CheckCircle2 size={17}/></span></div><strong>{emailOverview.loaded ? emailOverview.delivered : '—'}</strong><small>Confirmações recebidas do Resend</small></article>
        <article className="ops-metric"><div className="ops-metric-top"><span>Aberturas / cliques</span><span className="ops-metric-icon"><Mail size={17}/></span></div><strong>{emailOverview.loaded ? `${emailOverview.opened} / ${emailOverview.clicked}` : '—'}</strong><small>Eventos registrados pelo webhook</small></article>
      </div>
    </section>

    <section className="ops-section">
      <div className="ops-section-heading"><div><span className="eyebrow">ACOMPANHAMENTO</span><h2>Atividade recente</h2><p>Últimas publicações registradas em todas as redes disponíveis.</p></div></div>
      {activityRows.length ? <div className="network-recent-list">{activityRows.map(item => <div className="network-recent-row" key={`${item.network}-${item.id}`}>
        <span className={`network-recent-icon ${item.network === 'Instagram' ? 'instagram' : 'telegram'}`}>{item.network === 'Instagram' ? <Instagram size={17}/> : <MessageCircle size={17}/>}</span>
        <div><strong>{item.network}</strong><span>{item.created_at ? new Date(item.created_at).toLocaleString('pt-BR',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}) : 'Data não disponível'}</span></div>
        <span className={`network-recent-status ${item.status === 'failed' ? 'is-failed' : item.status === 'published' ? 'is-done' : ''}`}>{statusLabel(item.status)}</span>
      </div>)}</div> : <div className="ops-all-clear"><CheckCircle2 size={20}/><div><strong>Nenhuma publicação registrada ainda.</strong><p>Quando houver atividade nas redes, ela aparecerá aqui.</p></div></div>}
    </section>
  </WorkspaceShell>;
}