import type { Database } from "@/integrations/supabase/types";
import { csvCoins, csvDate, csvNumber, csvText, toCsv } from "@/lib/csv";
import { transactionUnit, type MaterialUnits } from "@/lib/recycling";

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

type CsvTransaction = Pick<Transaction, "created_at" | "description" | "type" | "category" | "material" | "weight_kg" | "amount"> & { unit?: string | null };

export const TRANSACTION_CSV_HEADER = ["Data", "Descrição", "Tipo", "Categoria", "Material", "Quantidade", "Unidade", "Valor (FC)"];

export function transactionCsvRow(t: CsvTransaction, units: MaterialUnits): string[] {
  const hasQuantity = Number(t.weight_kg ?? 0) > 0;
  return [
    csvDate(t.created_at),
    csvText(t.description),
    t.type === "credit" ? "Recebido" : "Gasto",
    csvText(categoryLabel(t.category)),
    csvText(t.material ?? ""),
    hasQuantity ? csvNumber(t.weight_kg) : "",
    hasQuantity ? transactionUnit(t, units) : "",
    `${t.type === "credit" ? "" : "-"}${csvCoins(t.amount)}`,
  ];
}

export const statementCsv = (transactions: readonly CsvTransaction[], units: MaterialUnits) =>
  toCsv(TRANSACTION_CSV_HEADER, transactions.map((t) => transactionCsvRow(t, units)));
