export const LEVELS = [
  { name: "Iniciante", minKg: 0 },
  { name: "Aprendiz", minKg: 10 },
  { name: "Intermediário", minKg: 50 },
  { name: "Avançado", minKg: 100 },
  { name: "Especialista", minKg: 200 },
  { name: "Mestre Eco", minKg: 500 },
] as const;

/** Nível atual, próximo nível e avanço (0 a 100) entre os dois. */
export function levelProgress(totalKg: number) {
  const index = LEVELS.reduce((found, level, i) => (totalKg >= level.minKg ? i : found), 0);
  const current = LEVELS[index];
  const next = LEVELS[index + 1] ?? null;
  return {
    current: current.name,
    next: next?.name ?? null,
    missingKg: next ? next.minKg - totalKg : 0,
    percent: next ? ((totalKg - current.minKg) / (next.minKg - current.minKg)) * 100 : 100,
  };
}
