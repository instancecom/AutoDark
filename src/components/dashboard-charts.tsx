import { Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

type AnalyticsData = {
  days: Array<{ date: string; label: string; instagram: number; telegram: number }>;
  networks: Array<{ network: string; published: number; pending: number; failed: number }>;
};
export default function DashboardCharts({ data, loaded, variant = "area" }: { data: AnalyticsData; loaded: boolean; variant?: "area" | "bar" }) {
  if (!loaded) return <div className="analytics-empty">Carregando dados do período…</div>;
  if (variant === "bar") return (
    <ResponsiveContainer width="100%" height={250}>
      <BarChart data={data.networks} margin={{ top: 12, right: 12, left: -18, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))"/>
        <XAxis dataKey="network" tickLine={false} axisLine={false} tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }}/>
        <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={34} tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 10 }}/>
        <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 10, fontSize: 12 }}/>
        <Legend/>
        <Bar dataKey="published" name="Concluídas / enviadas" fill="hsl(var(--success))" radius={[5,5,0,0]}/>
        <Bar dataKey="pending" name="Pendentes / fila" fill="hsl(var(--primary))" radius={[5,5,0,0]}/>
        <Bar dataKey="failed" name="Com falha" fill="hsl(var(--destructive))" radius={[5,5,0,0]}/>
      </BarChart>
    </ResponsiveContainer>
  );
  return (
    <ResponsiveContainer width="100%" height={270}>
      <AreaChart data={data.days} margin={{ top: 12, right: 12, left: -18, bottom: 0 }}>
        <defs>
          <linearGradient id="instagramFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#d85b91" stopOpacity={0.28}/><stop offset="95%" stopColor="#d85b91" stopOpacity={0.02}/></linearGradient>
          <linearGradient id="telegramFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#279bd6" stopOpacity={0.24}/><stop offset="95%" stopColor="#279bd6" stopOpacity={0.02}/></linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))"/>
        <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={22} tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 10 }}/>
        <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={34} tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 10 }}/>
        <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 10, fontSize: 12 }}/>
        <Legend/>
        <Area type="monotone" dataKey="instagram" name="Instagram" stroke="#d85b91" strokeWidth={2} fill="url(#instagramFill)" activeDot={{ r: 4 }}/>
        <Area type="monotone" dataKey="telegram" name="Telegram" stroke="#279bd6" strokeWidth={2} fill="url(#telegramFill)" activeDot={{ r: 4 }}/>
      </AreaChart>
    </ResponsiveContainer>
  );
}
