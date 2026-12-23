import { monthKey } from "@/lib/dates";
import { recycledTotals, type MaterialUnits } from "@/lib/recycling";

interface Tx {
  type: string;
  category: string;
  material: string | null;
  weight_kg: number | null;
  unit?: string | null;
  amount: number;
  created_at: string;
}

export interface Achievement {
  id: string;
  title: string;
  description: string;
  icon: string;
  value: number;
  target: number;
  done: boolean;
}

const isRecycling = (t: Tx) => t.type === "credit" && t.category === "reciclagem";

/** Maior sequência de meses seguidos com pelo menos uma reciclagem. */
export function longestMonthStreak(dates: readonly string[]): number {
  const months = [...new Set(dates.map((d) => {
    const [year, month] = monthKey(d).split("-").map(Number);
    return year * 12 + month;
  }))].sort((a, b) => a - b);
  let best = 0;
  let current = 0;
  months.forEach((m, i) => {
    current = i > 0 && m === months[i - 1] + 1 ? current + 1 : 1;
    best = Math.max(best, current);
  });
  return best;
}

export function achievements(transactions: readonly Tx[], units: MaterialUnits): Achievement[] {
  const recycling = transactions.filter(isRecycling);
  const kg = recycledTotals(recycling, units).kg ?? 0;
  const materials = new Set(recycling.map((t) => (t.material ?? "").trim().toLowerCase()).filter(Boolean)).size;
  const redemptions = transactions.filter((t) => t.type === "debit" && t.category === "resgate").length;
  const streak = longestMonthStreak(recycling.map((t) => t.created_at));

  const list: Omit<Achievement, "done">[] = [
    { id: "first", icon: "🌱", title: "Primeira entrega", description: "Faça sua primeira reciclagem", value: recycling.length, target: 1 },
    { id: "ten", icon: "♻️", title: "Reciclador frequente", description: "Complete 10 entregas", value: recycling.length, target: 10 },
    { id: "fifty", icon: "🏅", title: "Veterano", description: "Complete 50 entregas", value: recycling.length, target: 50 },
    { id: "kg50", icon: "⚖️", title: "Peso pesado", description: "Recicle 50 kg", value: kg, target: 50 },
    { id: "kg200", icon: "🏋️", title: "Força verde", description: "Recicle 200 kg", value: kg, target: 200 },
    { id: "materials", icon: "🧩", title: "Diversidade", description: "Recicle 3 materiais diferentes", value: materials, target: 3 },
    { id: "streak", icon: "🔥", title: "Constância", description: "Recicle em 3 meses seguidos", value: streak, target: 3 },
    { id: "redeem", icon: "🎁", title: "Primeira troca", description: "Resgate um produto", value: redemptions, target: 1 },
  ];
  return list.map((a) => ({ ...a, done: a.value >= a.target }));
}

/** FC ganhos com reciclagem no mês informado. */
export const recyclingFcInMonth = (transactions: readonly Tx[], month: string) =>
  transactions.filter((t) => isRecycling(t) && monthKey(t.created_at) === month).reduce((sum, t) => sum + Number(t.amount), 0);
