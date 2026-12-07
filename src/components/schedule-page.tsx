import { useState } from "react";
import { useRouter } from "@tanstack/react-router";
import { Plus, X, Pause, Play, Clock } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import type { WorkspaceData } from "@/lib/workspace";
import { WorkspaceShell } from "./workspace-shell";
export function SchedulePage({ data }: { data: WorkspaceData }) {
  const router = useRouter();
  const [day, setDay] = useState<number | null>(null);
  const [time, setTime] = useState("10:00");
  const [busy, setBusy] = useState(false);
  async function add() {
    if (day === null) return;
    setBusy(true);
    const { error } = await supabase
      .from("weekly_slots")
      .insert({ user_id: data.userId, day, time });
    if (error) toast.error("Esse horário já existe ou não pôde ser salvo.");
    else {
      toast.success("Horário salvo.");
      setDay(null);
      await router.invalidate();
    }
    setBusy(false);
  }
  async function remove(id: string) {
    const { error } = await supabase.from("weekly_slots").delete().eq("id", id);
    if (error) toast.error("Não foi possível remover.");
    else await router.invalidate();
  }
  async function pause() {
    const { error } = await supabase
      .from("profiles")
      .update({ paused: !data.profile?.paused })
      .eq("id", data.userId);
    if (error) toast.error("Não foi possível alterar a programação.");
    else await router.invalidate();
  }
  return (
    <WorkspaceShell data={data}>
      <div className="page-heading">
        <div>
          <h1>
            Agendamento<span className="text-primary">.</span>
          </h1>
          <p className="subtitle">Uma programação semanal, no seu ritmo.</p>
        </div>
        <Button variant="outline" onClick={pause}>
          {data.profile?.paused ? <Play /> : <Pause />}
          {data.profile?.paused ? "Retomar programação" : "Pausar programação"}
        </Button>
      </div>
      <div className="flex gap-3 items-center border-y border-border py-5 mb-5">
        <Clock size={18} className="text-primary" />
        <div>
          <div className="text-xs font-semibold">{data.profile?.timezone}</div>
          <p className="subtitle">
            {data.slots.length} horários por semana ·{" "}
            {data.profile?.paused ? "Programação pausada" : "Programação configurável"}
          </p>
        </div>
      </div>
      {[
        "Segunda-feira",
        "Terça-feira",
        "Quarta-feira",
        "Quinta-feira",
        "Sexta-feira",
        "Sábado",
        "Domingo",
      ].map((label, i) => {
        const value = (i + 1) % 7;
        return (
          <div className="slot-row" key={label}>
            <h3>{label}</h3>
            <div className="flex flex-wrap gap-2 flex-1">
              {data.slots
                .filter((s) => s.day === value)
                .map((s) => (
                  <span key={s.id} className="time-pill">
                    {s.time.slice(0, 5)}
                    <Button
                      variant="ghost"
                      size="icon"
                      title={`Remover ${s.time}`}
                      onClick={() => remove(s.id)}
                    >
                      <X />
                    </Button>
                  </span>
                ))}
              {!data.slots.some((s) => s.day === value) && (
                <span className="text-xs text-muted-foreground py-2">Sem publicação</span>
              )}
            </div>
            <Button variant="ghost" size="sm" onClick={() => setDay(value)}>
              <Plus /> Adicionar horário
            </Button>
          </div>
        );
      })}
      <p className="subtitle mt-6">
        Em cada horário, o vídeo mais antigo ainda não publicado vai para o Instagram conectado. A
        moldura ainda não é aplicada ao vídeo.
      </p>
      {day !== null && (
        <div
          className="fixed inset-0 bg-foreground/40 z-50 flex items-center justify-center p-5"
          role="dialog"
          aria-label="Adicionar horário"
        >
          <form
            className="bg-card border border-border rounded-lg p-6 w-full max-w-sm"
            onSubmit={(e) => {
              e.preventDefault();
              add();
            }}
          >
            <h2 className="text-lg font-bold mb-5">Novo horário</h2>
            <label className="field">
              Horário de publicação
              <input type="time" required value={time} onChange={(e) => setTime(e.target.value)} />
            </label>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setDay(null)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={busy}>
                Salvar horário
              </Button>
            </div>
          </form>
        </div>
      )}
    </WorkspaceShell>
  );
}
