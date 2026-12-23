/** Número no padrão brasileiro, sem casas decimais desnecessárias: 1234.5 → "1.234,5". */
export const formatNumber = (value: number | string | null | undefined, maxDecimals = 2) =>
  Number(value ?? 0).toLocaleString("pt-BR", { maximumFractionDigits: maxDecimals });

/** Valor em Fênix Coins sem a unidade, sempre com duas casas: 87.3 → "87,30". */
export const formatCoins = (value: number | string | null | undefined) =>
  Number(value ?? 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Valor em Fênix Coins com a unidade: 87.3 → "87,30 FC". */
export const formatFC = (value: number | string | null | undefined) => `${formatCoins(value)} FC`;
