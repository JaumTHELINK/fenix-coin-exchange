/** Mês no fuso do aparelho ("2026-12"); evita que registros da noite caiam no mês seguinte. */
export function monthKey(value: string | Date): string {
  const date = new Date(value);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

export function monthLabel(key: string, style: "long" | "short" = "long"): string {
  const [year, month] = key.split("-").map(Number);
  return new Date(year, month - 1, 1).toLocaleString("pt-BR", { month: style, year: style === "long" ? "numeric" : "2-digit" });
}

/** Os últimos `count` meses, do mais antigo para o atual. */
export function lastMonths(count: number, now = new Date()): string[] {
  return Array.from({ length: count }, (_, i) => monthKey(new Date(now.getFullYear(), now.getMonth() - (count - 1 - i), 1)));
}
