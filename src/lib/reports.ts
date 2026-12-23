import { lastMonths, monthKey } from "@/lib/dates";
import { recycledTotals, type MaterialUnits, type RecycledTotals } from "@/lib/recycling";

export interface ReportTx {
  user_id: string;
  type: string;
  amount: number;
  category: string;
  description: string;
  material: string | null;
  weight_kg: number | null;
  unit: string | null;
  collection_point_id: string | null;
  recorded_by: string | null;
  created_at: string;
}

const isRecycling = (t: ReportTx) => t.type === "credit" && t.category === "reciclagem";

/** FC creditados por reciclagem e usados em resgates, mês a mês. */
export function monthlySeries(txs: readonly ReportTx[], count = 12, now = new Date()) {
  const rows = new Map(lastMonths(count, now).map((month) => [month, { month, recycled: 0, redeemed: 0 }]));
  for (const t of txs) {
    const row = rows.get(monthKey(t.created_at));
    if (!row) continue;
    if (isRecycling(t)) row.recycled += Number(t.amount);
    else if (t.type === "debit" && t.category === "resgate") row.redeemed += Number(t.amount);
  }
  return [...rows.values()];
}

export interface PointSummary {
  id: string | null;
  fc: number;
  deliveries: number;
  recyclers: number;
  totals: RecycledTotals;
}

/** Resultado por ponto de coleta; `id` nulo reúne lançamentos sem ponto informado. */
export function byCollectionPoint(txs: readonly ReportTx[], units: MaterialUnits): PointSummary[] {
  const groups = new Map<string | null, ReportTx[]>();
  for (const t of txs.filter(isRecycling)) groups.set(t.collection_point_id, [...(groups.get(t.collection_point_id) ?? []), t]);
  return [...groups.entries()]
    .map(([id, list]) => ({
      id,
      fc: list.reduce((sum, t) => sum + Number(t.amount), 0),
      deliveries: list.length,
      recyclers: new Set(list.map((t) => t.user_id)).size,
      totals: recycledTotals(list, units),
    }))
    .sort((a, b) => Number(a.id === null) - Number(b.id === null) || b.fc - a.fc);
}
