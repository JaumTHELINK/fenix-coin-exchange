import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { monthLabel } from "@/lib/dates";
import { formatFC, formatNumber } from "@/lib/format";

interface Row {
  month: string;
  recycled: number;
  redeemed: number;
}

// Par validado para daltonismo e contraste sobre fundo branco.
const SERIES = [
  { key: "recycled", label: "Creditados por reciclagem", color: "#0c885d" },
  { key: "redeemed", label: "Usados em resgates", color: "#2a78d6" },
] as const;

const Swatch = ({ color }: { color: string }) => <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: color }} />;

const ChartTooltip = ({ active, payload }: { active?: boolean; payload?: { payload: Row }[] }) => {
  const row = payload?.[0]?.payload;
  if (!active || !row) return null;
  return (
    <div className="rounded-lg border border-border bg-popover p-3 text-xs shadow-card">
      <p className="mb-1 font-semibold text-foreground">{monthLabel(row.month)}</p>
      {SERIES.map((s) => (
        <p key={s.key} className="flex items-center gap-2 text-muted-foreground">
          <Swatch color={s.color} /> {s.label}: <span className="ml-auto pl-3 font-medium tabular-nums text-foreground">{formatFC(row[s.key])}</span>
        </p>
      ))}
    </div>
  );
};

const MonthlyChart = ({ data }: { data: Row[] }) => (
  <div className="rounded-xl bg-card p-6 shadow-card">
    <h3 className="font-semibold text-foreground">Fênix Coins por mês</h3>
    <p className="text-xs text-muted-foreground">Últimos 12 meses, em FC.</p>
    <div className="my-3 flex flex-wrap gap-4 text-xs text-muted-foreground">
      {SERIES.map((s) => <span key={s.key} className="flex items-center gap-2"><Swatch color={s.color} /> {s.label}</span>)}
    </div>
    <div className="h-64" role="img" aria-label="Gráfico de Fênix Coins creditados por reciclagem e usados em resgates nos últimos 12 meses. Os valores estão na tabela abaixo.">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} barGap={2} barCategoryGap="25%" margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
          <XAxis dataKey="month" tickFormatter={(m: string) => monthLabel(m, "short").replace(/\.? de /, "/").replace(".", "")} tickLine={false} axisLine={{ stroke: "hsl(var(--border))" }} tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} minTickGap={8} />
          <YAxis width={52} tickFormatter={(v: number) => formatNumber(v, 0)} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} />
          <Tooltip content={<ChartTooltip />} cursor={{ fill: "hsl(var(--muted))", opacity: 0.6 }} />
          {SERIES.map((s) => <Bar key={s.key} dataKey={s.key} name={s.label} fill={s.color} radius={[4, 4, 0, 0]} maxBarSize={20} />)}
        </BarChart>
      </ResponsiveContainer>
    </div>
    <details className="mt-3 text-sm">
      <summary className="cursor-pointer text-muted-foreground hover:text-foreground">Ver em tabela</summary>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="border-b border-border text-left text-muted-foreground">
              <th className="py-2 pr-2 font-medium">Mês</th>
              {SERIES.map((s) => <th key={s.key} className="py-2 pr-2 text-right font-medium">{s.label}</th>)}
            </tr>
          </thead>
          <tbody>
            {[...data].reverse().map((r) => (
              <tr key={r.month} className="border-b border-border/50 last:border-0">
                <td className="py-2 pr-2 text-foreground">{monthLabel(r.month)}</td>
                {SERIES.map((s) => <td key={s.key} className="py-2 pr-2 text-right tabular-nums text-foreground">{formatFC(r[s.key])}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  </div>
);

export default MonthlyChart;
