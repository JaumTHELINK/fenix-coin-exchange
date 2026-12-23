import { formatNumber } from "@/lib/format";

// A coluna `weight_kg` guarda a quantidade na unidade do material (kg, litros ou unidades).
// Lançamentos antigos sem `unit` usam a unidade de `material_rates`; sem ela, assume-se kg.
export type MaterialUnits = ReadonlyMap<string, string>;
export type RecycledTotals = Record<string, number>;

const materialKey = (material: string) => material.trim().toLocaleLowerCase("pt-BR");

export function normalizeUnit(unit: string | null | undefined): string {
  const value = (unit ?? "").trim().toLowerCase().replace(/\.$/, "");
  if (!value || /^(kgs?|kilos?|quilos?|quilogramas?)$/.test(value)) return "kg";
  if (/^(l|lts?|litros?)$/.test(value)) return "L";
  if (/^(u|un|und|unds|unid|unids|unidades?)$/.test(value)) return "un.";
  return value;
}

export const buildMaterialUnits = (rates: readonly { material: string; unit: string }[]): MaterialUnits =>
  new Map(rates.map((rate) => [materialKey(rate.material), normalizeUnit(rate.unit)]));

export const unitOf = (material: string | null | undefined, units: MaterialUnits) =>
  units.get(materialKey(material ?? "")) ?? "kg";

export const transactionUnit = (t: { material: string | null; unit?: string | null }, units: MaterialUnits) =>
  t.unit ? normalizeUnit(t.unit) : unitOf(t.material, units);

/** Soma as quantidades recicladas separando por unidade. */
export function recycledTotals(
  transactions: readonly { material: string | null; weight_kg: number | null; unit?: string | null }[],
  units: MaterialUnits,
): RecycledTotals {
  const totals: RecycledTotals = {};
  for (const t of transactions) {
    const quantity = Number(t.weight_kg ?? 0);
    if (!(quantity > 0)) continue;
    const unit = transactionUnit(t, units);
    totals[unit] = (totals[unit] ?? 0) + quantity;
  }
  return totals;
}

/** Totais prontos para a tela, com kg primeiro: ["12,5 kg", "3 L"]. */
export function formatRecycled(totals: RecycledTotals): string[] {
  const parts = Object.entries(totals)
    .sort(([a], [b]) => Number(b === "kg") - Number(a === "kg") || a.localeCompare(b))
    .map(([unit, quantity]) => `${formatNumber(quantity)} ${unit}`);
  return parts.length ? parts : ["0 kg"];
}
