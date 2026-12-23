import { format } from "date-fns";
import { formatCoins, formatNumber } from "@/lib/format";

// Segurança: textos iniciados por estes caracteres seriam executados como fórmula na planilha.
export const csvText = (value: string) => {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
};
export const csvNumber = (value: number | string | null) => formatNumber(value).replace(/\./g, "");
export const csvCoins = (value: number | string | null) => formatCoins(value).replace(/\./g, "");
export const csvDate = (value: string) => format(new Date(value), "dd/MM/yyyy HH:mm");

/** CSV com ";" e BOM, formato que o Excel em português abre direto. */
export const toCsv = (header: readonly string[], rows: readonly (readonly string[])[]) =>
  "\uFEFF" + [header, ...rows].map((r) => r.join(";")).join("\r\n");

export function downloadCsv(content: string, name: string) {
  const url = URL.createObjectURL(new Blob([content], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `${name}-${format(new Date(), "yyyy-MM-dd")}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
