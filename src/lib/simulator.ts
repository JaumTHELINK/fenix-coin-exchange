export interface Rate {
  quantity_per_fenix: number;
  fenix_per_unit: number;
}

/** Mesma conta do servidor: quantidade e resultado com duas casas. */
export function simulateFC(quantity: number, rate: Rate): number {
  const perFenix = Number(rate.quantity_per_fenix);
  if (!(quantity > 0) || !(perFenix > 0)) return 0;
  const rounded = Math.round(quantity * 100) / 100;
  return Math.round(((rounded * Number(rate.fenix_per_unit)) / perFenix + Number.EPSILON) * 100) / 100;
}

/** Lê quantidades digitadas com vírgula ou ponto. */
export const parseQuantity = (value: string) => {
  const n = Number(value.trim().replace(",", "."));
  return Number.isFinite(n) && n > 0 ? n : 0;
};
