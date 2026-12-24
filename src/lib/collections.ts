import { simulateFC, parseQuantity, type Rate } from "@/lib/simulator";

export type CollectionStatus =
  | "solicitado" | "aceito" | "a_caminho" | "aguardando_confirmacao" | "aguardando_aprovacao" | "concluido" | "cancelado";

export interface CollectionItem {
  material_id: string;
  material: string;
  unit: string;
  estimated_quantity: number | null;
  collected_quantity: number | null;
  amount: number | null;
}

export interface CollectionRequest {
  id: string;
  origin: "pedido" | "avulsa";
  status: CollectionStatus;
  neighborhood: string;
  preferred_date: string | null;
  period: string;
  estimated_fc: number | null;
  total_fc: number | null;
  review_reason: string | null;
  created_at: string;
  collected_at: string | null;
  finished_at: string | null;
  address: string | null;
  phone: string | null;
  notes: string | null;
  items: CollectionItem[];
  resident_name?: string | null;
  collector_name?: string | null;
  collector_photo?: string | null;
}

export interface MaterialRate extends Rate {
  id: string;
  material: string;
  unit: string;
  examples: string;
}

export const STATUS_LABEL: Record<CollectionStatus, string> = {
  solicitado: "Aguardando coletor",
  aceito: "Aceita",
  a_caminho: "Coletor a caminho",
  aguardando_confirmacao: "Aguardando confirmação do morador",
  aguardando_aprovacao: "Aguardando aprovação",
  concluido: "Concluída",
  cancelado: "Cancelada",
};

export const PERIOD_LABEL: Record<string, string> = {
  manha: "Manhã",
  tarde: "Tarde",
  noite: "Noite",
  qualquer: "Qualquer horário",
};

export const isFinished = (r: Pick<CollectionRequest, "status">) => r.status === "concluido" || r.status === "cancelado";
export const canCancel = (r: Pick<CollectionRequest, "status">) => ["solicitado", "aceito", "a_caminho"].includes(r.status);

/** Data sem horário ("2026-12-24") em pt-BR, sem passar por fuso. */
export const formatDay = (day: string) => day.slice(0, 10).split("-").reverse().join("/");

/** Data local somada de `days`, no formato dos campos de data. */
export function localDay(days = 0, now = new Date()): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export type Quantities = Record<string, string>;

export const totalFC = (rates: readonly MaterialRate[], quantities: Quantities) =>
  Math.round(rates.reduce((sum, r) => sum + simulateFC(parseQuantity(quantities[r.id] ?? ""), r), 0) * 100) / 100;

export const toItems = (rates: readonly MaterialRate[], quantities: Quantities) =>
  rates.map((r) => ({ material_id: r.id, quantity: parseQuantity(quantities[r.id] ?? "") })).filter((i) => i.quantity > 0);

/** Quanto a coleta móvel paga a menos que o ponto fixo, em %. Zero ou negativo é inválido. */
export function mobileDiscount(fixed: Rate, mobile: Rate): number {
  const fixedValue = Number(fixed.fenix_per_unit) / Number(fixed.quantity_per_fenix);
  const mobileValue = Number(mobile.fenix_per_unit) / Number(mobile.quantity_per_fenix);
  return (1 - mobileValue / fixedValue) * 100;
}
