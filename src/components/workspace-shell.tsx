import { useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate, useRouter } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import {
  LayoutDashboard,
  Clapperboard,
  Scan,
  CalendarDays,
  Send,
  Settings,
  Zap,
  Menu,
  LogOut,
  ChevronDown,
  ArrowUpRight,
  Instagram,
  Youtube,
  Music2,
  Check,
  Clock,
  Upload,
  Plus,
  ArrowRight,
  Film,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import type { WorkspaceData } from "@/lib/workspace";
const navigation = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/videos", label: "Meus vídeos", icon: Clapperboard },
  { to: "/frames", label: "Molduras", icon: Scan },
  { to: "/schedule", label: "Agendamento", icon: CalendarDays },
  { to: "/publications", label: "Publicações", icon: Send },
  { to: "/settings", label: "Configurações", icon: Settings },
] as const;
export function Brand() {
  return (
    <div className="brand">
      <span className="brand-mark">
        <Zap size={22} fill="currentColor" />
      </span>
      AutoDark<span className="text-primary">.</span>
    </div>
  );
}
export function WorkspaceShell({ children, data }: { children: ReactNode; data?: WorkspaceData }) {
  const [open, setOpen] = useState(false);
  const path = useLocation().pathname;
  const navigate = useNavigate();
  const qc = useQueryClient();
  const router = useRouter();
  async function logout() {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    await navigate({ to: "/auth", replace: true });
  }
  const name = data?.profile?.name || "Seu espaço";
  return (
    <div className="workspace">
      <aside className={`sidebar ${open ? "open" : ""}`}>
        <Brand />
        <div className="sidebar-label">Workspace</div>
        <nav>
          {navigation.map((item) => (
            <Link
              key={item.to}
              to={data ? item.to : "/auth"}
              className={`nav-item ${path === item.to || (path === "/" && item.to === "/dashboard") ? "active" : ""}`}
              onClick={() => setOpen(false)}
            >
              <item.icon size={18} />
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="sidebar-label">Sua plataforma</div>
        <div className="px-3 text-xs leading-6 text-sidebar-muted">
          Instagram Reels
          <br />
          TikTok · YouTube Shorts
        </div>
        <div className="sidebar-footer">
          <div className="flex items-center gap-3">
            <div className="avatar">{data ? name.slice(0, 2).toUpperCase() : "AD"}</div>
            <div className="flex-1">
              <div className="text-xs font-semibold">{name}</div>
              <div className="mt-1 text-[10px] text-sidebar-muted">
                {data ? "Conta pessoal" : "Sua próxima publicação começa aqui"}
              </div>
            </div>
            {data ? (
              <Button variant="ghost" size="icon" title="Sair da conta" onClick={logout}>
                <LogOut />
              </Button>
            ) : null}
          </div>
        </div>
      </aside>
      <div className="main-area">
        <header className="topbar">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              className="mobile-menu"
              aria-label="Abrir menu"
              onClick={() => setOpen(!open)}
            >
              <Menu />
            </Button>
            <span className="text-xs text-muted-foreground">
              Workspace <span className="mx-3 text-border">/</span>{" "}
              <span className="font-medium text-foreground">
                {navigation.find((n) => n.to === path)?.label || "Dashboard"}
              </span>
            </span>
          </div>
          <div className="flex items-center gap-4">
            <span className="desktop-only text-xs text-muted-foreground">
              {new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long" }).format(
                new Date(),
              )}
            </span>
            {data ? (
              <Button
                variant="ghost"
                size="icon"
                title="Atualizar dados"
                onClick={() => router.invalidate()}
              >
                <Clock />
              </Button>
            ) : (
              <Button variant="outline" size="sm" asChild>
                <Link to="/auth">
                  Entrar <ArrowUpRight />
                </Link>
              </Button>
            )}
            <div className="avatar desktop-only">
              {data ? name.slice(0, 2).toUpperCase() : "AD"}
            </div>
          </div>
        </header>
        <main className="content">{children}</main>
      </div>
    </div>
  );
}
export function Empty({
  icon: Icon = Film,
  title,
  description,
  children,
}: {
  icon?: typeof Film;
  title: string;
  description: string;
  children?: ReactNode;
}) {
  return (
    <div className="empty">
      <div className="empty-icon">
        <Icon size={27} strokeWidth={1.4} />
      </div>
      <h3>{title}</h3>
      <p>{description}</p>
      {children}
    </div>
  );
}
export function Accounts({ accounts = [] }: { accounts?: WorkspaceData["accounts"] }) {
  return (
    <div className="panel">
      {[
        { name: "Instagram", sub: "Reels", icon: Instagram },
        { name: "TikTok", sub: "Vídeos curtos", icon: Music2 },
        { name: "YouTube", sub: "Shorts", icon: Youtube },
      ].map((p) => (
        <div className="account-row" key={p.name}>
          <div className="platform">
            <p.icon size={19} />
          </div>
          <div className="detail">
            <strong>{p.name}</strong>
            <p className="break-all">{p.name === "Instagram" && accounts.some((a) => a.platform === "instagram" && a.status === "connected")
              ? accounts.filter((a) => a.platform === "instagram" && a.status === "connected").map((a) => `@${a.username ?? a.provider_account_id}`).join(", ")
              : p.sub}</p>
          </div>
          <span className="status-pill">{p.name === "Instagram" && accounts.some((a) => a.platform === "instagram" && a.status === "connected") ? "Conectada" : "Não conectada"}</span>
        </div>
      ))}
      <div className="setup-note">
        Publicação automática ainda indisponível.
      </div>
    </div>
  );
}
export function Dashboard({ data }: { data?: WorkspaceData }) {
  const videos = data?.videos ?? [];
  const pubs = data?.publications ?? [];
  const waiting = videos.filter((v) => !["published", "failed"].includes(v.status)).length;
  const stats = [
    {
      label: "Vídeos importados",
      value: videos.length,
      note: "Na sua biblioteca",
      icon: Clapperboard,
      tone: "",
    },
    {
      label: "Na fila de publicação",
      value: waiting,
      note: "Aguardando os próximos passos",
      icon: Clock,
      tone: "amber",
    },
    {
      label: "Publicações agendadas",
      value: pubs.filter((p) => p.status === "waiting").length,
      note: "Tudo no seu tempo",
      icon: CalendarDays,
      tone: "",
    },
    {
      label: "Publicações concluídas",
      value: pubs.filter((p) => p.status === "published").length,
      note: "Confirmadas pelas plataformas",
      icon: Check,
      tone: "green",
    },
  ];
  const now = new Date();
  const monday = new Date(now);
  monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  return (
    <WorkspaceShell {...(data ? { data } : {})}>
      <div className="page-heading">
        <div>
          <div className="eyebrow mb-2">SEU CONTEÚDO, NO RITMO CERTO</div>
          <h1>
            Visão geral<span className="text-primary">.</span>
          </h1>
          <p className="subtitle">Tudo pronto para organizar sua próxima publicação.</p>
        </div>
        <Button asChild>
          <Link to={data ? "/videos" : "/auth"}>
            <Plus /> Importar vídeos
          </Link>
        </Button>
      </div>
      <div className="stats">
        {stats.map((s) => (
          <div className="stat" key={s.label}>
            <div className="stat-top">
              {s.label}
              <span className={`icon-tile ${s.tone}`}>
                <s.icon size={16} />
              </span>
            </div>
            <div className="stat-number">{s.value.toString().padStart(2, "0")}</div>
            <div className="stat-note">{s.note}</div>
          </div>
        ))}
      </div>
      <div className="dashboard-columns">
        <div>
          <div className="section-title">
            <h2>Próximas publicações</h2>
            <Button variant="link" size="sm" asChild>
              <Link to={data ? "/schedule" : "/auth"}>
                Ver agendamento <ArrowRight />
              </Link>
            </Button>
          </div>
          <div className="panel">
            <div className="week-strip">
              {["SEG", "TER", "QUA", "QUI", "SEX", "SÁB", "DOM"].map((day, i) => {
                const d = new Date(monday);
                d.setDate(monday.getDate() + i);
                return (
                  <div
                    className={`week-day ${d.toDateString() === now.toDateString() ? "today" : ""}`}
                    key={day}
                  >
                    {day}
                    <strong>{d.getDate().toString().padStart(2, "0")}</strong>
                  </div>
                );
              })}
            </div>
            <Empty
              icon={CalendarDays}
              title="Sua agenda está livre"
              description="Importe seus vídeos e defina os horários para preparar sua fila de publicações."
            >
              <Button variant="outline" size="sm" asChild>
                <Link to={data ? "/schedule" : "/auth"}>
                  <Plus /> Configurar agendamento
                </Link>
              </Button>
            </Empty>
          </div>
          <div className="section-title mt-7">
            <h2>Acesso rápido</h2>
            <span className="eyebrow">Seu próximo passo</span>
          </div>
          <div className="quick-actions">
            {[
              { to: "/videos", label: "Importar vídeos", icon: Upload },
              { to: "/frames", label: "Adicionar moldura", icon: Scan },
              { to: "/schedule", label: "Definir horários", icon: CalendarDays },
            ].map((a) => (
              <Button key={a.to} variant="outline" className="quick-action" asChild>
                <Link to={data ? a.to : "/auth"}>
                  <a.icon className="text-primary" />
                  <span>{a.label}</span>
                  <ArrowUpRight className="ml-auto text-muted-foreground" />
                </Link>
              </Button>
            ))}
          </div>
          <div className="section-title mt-8">
            <h2>Atividade recente</h2>
            <span className="eyebrow">
              {pubs.filter((p) => p.status === "failed").length} erros de publicação
            </span>
          </div>
          <div className="panel">
            {videos.length ? (
              videos.slice(0, 3).map((v) => (
                <div className="activity-row" key={v.id}>
                  <span className="flex items-center gap-3">
                    <Clapperboard size={17} className="text-primary" />
                    {v.name}
                  </span>
                  <span className="status-pill">Importado</span>
                </div>
              ))
            ) : (
              <div className="px-5 py-7 text-xs text-muted-foreground flex items-center gap-3">
                <Clock size={17} /> Suas atividades aparecerão aqui.
              </div>
            )}
          </div>
        </div>
        <div>
          <div className="section-title">
            <h2>Contas sociais</h2>
            <Button variant="ghost" size="icon" title="Configurar contas" asChild>
              <Link to={data ? "/settings" : "/auth"}>
                <Settings />
              </Link>
            </Button>
          </div>
          <Accounts accounts={data?.accounts ?? []} />
          <div className="section-title mt-7">
            <h2>Da ideia à publicação</h2>
            <span className="eyebrow">Seu fluxo</span>
          </div>
          <div className="border-t border-border">
            {[
              {
                title: "Importe seu conteúdo",
                text: "Seus vídeos em um só lugar.",
                done: videos.length > 0,
              },
              {
                title: "Dê a sua identidade",
                text: "Adicione sua moldura personalizada.",
                done: (data?.frames.length ?? 0) > 0,
              },
              {
                title: "Prepare sua programação",
                text: "Escolha dias e horários da semana.",
                done: (data?.slots.length ?? 0) > 0,
              },
              { title: "Revise e aprove", text: "A última palavra é sempre sua.", done: false },
            ].map((s, i) => (
              <div className="flex gap-3 py-5 border-b border-border" key={s.title}>
                <span className={`icon-tile shrink-0 ${s.done ? "green" : ""}`}>
                  {s.done ? <Check size={15} /> : <span className="text-xs">0{i + 1}</span>}
                </span>
                <div>
                  <div className="text-xs font-semibold">{s.title}</div>
                  <p className="mt-1.5 text-[11px] text-muted-foreground">{s.text}</p>
                </div>
              </div>
            ))}
          </div>
          <div className="mt-6 flex items-center gap-2 text-[11px] text-muted-foreground">
            <span className="size-1.5 rounded-full bg-primary" /> Seus arquivos são privados e
            protegidos.
          </div>
        </div>
      </div>
    </WorkspaceShell>
  );
}
