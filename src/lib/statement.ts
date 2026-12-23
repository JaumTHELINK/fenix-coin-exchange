import { format } from "date-fns";
import type { Database } from "@/integrations/supabase/types";
import { formatCoins, formatNumber } from "@/lib/format";
import { unitOf, type MaterialUnits } from "@/lib/recycling";

type Transaction = Database["public"]["Tables"]["transactions"]["Row"];

export const TRANSACTION_CATEGORIES = [
  { value: "reciclagem", label: "Reciclagem" },
  { value: "resgate", label: "Resgate" },
  { value: "troca", label: "Troca" },
  { value: "bonus", label: "Bônus" },
  { value: "estorno", label: "Estorno" },
  { value: "venda", label: "Venda" },
] as const;

/** Compara categorias sem depender de acento ou maiúsculas ("Bônus" = "bonus"). */
export const normalizeCategory = (category: string) =>
  category.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();

export const categoryLabel = (category: string) =>
  TRANSACTION_CATEGORIES.find((c) => c.value === normalizeCategory(category))?.label ?? category;

// Segurança: textos iniciados por estes caracteres seriam executados como fórmula na planilha.
const csvText = (value: string) => {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
};

/** CSV com ";" e vírgula decimal, formato que o Excel em português abre direto. */
export function statementCsv(transactions: readonly Transaction[], units: MaterialUnits): string {
  const header = ["Data", "Descrição", "Tipo", "Categoria", "Material", "Quantidade", "Unidade", "Valor (FC)"];
  const rows = transactions.map((t) => {
    const hasQuantity = Number(t.weight_kg ?? 0) > 0;
    return [
      format(new Date(t.created_at), "dd/MM/yyyy HH:mm"),
      csvText(t.description),
      t.type === "credit" ? "Recebido" : "Gasto",
      csvText(categoryLabel(t.category)),
      csvText(t.material ?? ""),
      hasQuantity ? formatNumber(t.weight_kg).replace(/\./g, "") : "",
      hasQuantity ? unitOf(t.material, units) : "",
      `${t.type === "credit" ? "" : "-"}${formatCoins(t.amount).replace(/\./g, "")}`,
    ].join(";");
  });
  return "\uFEFF" + [header.join(";"), ...rows].join("\r\n");
}
