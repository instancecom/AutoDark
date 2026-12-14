import { createFileRoute } from "@tanstack/react-router";
import { Send } from "lucide-react";
import { loadWorkspace, pageHead } from "@/lib/workspace";
import { WorkspaceShell, Empty } from "@/components/workspace-shell";
export const Route = createFileRoute("/_authenticated/publications")({
  validateSearch: (search: Record<string, unknown>) => ({ channel: typeof search["channel"] === "string" ? search["channel"] : undefined }),
  head: () =>
    pageHead("Publicações", "Acompanhe o histórico e os resultados oficiais de suas publicações."),
  loader: ({ context, location }) => loadWorkspace(context.queryClient, new URLSearchParams(location.searchStr).get("channel") || undefined),
  staleTime: 15_000,
  component: Publications,
});
function Publications() {
  const data = Route.useLoaderData();
  return (
    <WorkspaceShell data={data}>
      <div className="page-heading">
        <div>
          <h1>
            Publicações<span className="text-primary">.</span>
          </h1>
          <p className="subtitle">Cada publicação, do agendamento à confirmação.</p>
        </div>
      </div>
      <div className="panel">
        {data.publications.length ? (
          data.publications.map((p) => (
            <div className="activity-row" key={p.id}>
              <div>
                <strong>{p.platform}</strong>
                <p className="subtitle">
                  {new Date(p.scheduled_at).toLocaleString("pt-BR", {
                    timeZone: data.profile?.timezone ?? "America/Sao_Paulo",
                  })}
                </p>
                {p.error && <p className="text-destructive">{p.error}</p>}
                {p.provider_id && <p className="subtitle">ID: {p.provider_id}</p>}
              </div>
              <span className="status-pill">
                {{
                  waiting: "Aguardando",
                  processing: "Em processamento",
                  published: "Publicado",
                  failed: "Falhou",
                  cancelled: "Cancelado",
                }[p.status] ?? p.status}
              </span>
            </div>
          ))
        ) : (
          <Empty
            icon={Send}
            title="Nenhuma publicação ainda"
            description="Quando suas contas estiverem conectadas e seus conteúdos aprovados, acompanhe os resultados aqui."
          />
        )}
      </div>
    </WorkspaceShell>
  );
}
