import { describe, expect, it } from "vitest";
import { achievements, longestMonthStreak, recyclingFcInMonth } from "@/lib/achievements";
import { formatCode, parseCode, qrPayload } from "@/lib/codes";
import { lastMonths, monthKey } from "@/lib/dates";
import { levelProgress } from "@/lib/levels";
import { recycledTotals } from "@/lib/recycling";
import { byCollectionPoint, monthlySeries, type ReportTx } from "@/lib/reports";
import { parseQuantity, simulateFC } from "@/lib/simulator";

const at = (y: number, m: number, d = 10, h = 12) => new Date(y, m - 1, d, h).toISOString();
const tx = (over: Partial<ReportTx> = {}): ReportTx => ({
  user_id: "a", type: "credit", amount: 10, category: "reciclagem", description: "", material: "Plástico", weight_kg: 5,
  unit: "kg", collection_point_id: "p1", recorded_by: null, collection_request_id: null, created_at: at(2026, 12), ...over,
});
const none = new Map<string, string>();

describe("códigos", () => {
  it("lê QR e código digitado", () => {
    expect(parseCode("pickup", qrPayload("pickup", "ABCD2345"))).toBe("ABCD2345");
    expect(parseCode("recycler", " abcd-2345 ")).toBe("ABCD2345");
    expect(parseCode("recycler", "529.982.247-25")).toBe("52998224725");
    expect(formatCode("ABCD2345")).toBe("ABCD-2345");
  });
  it("recusa QR do outro tipo e vazio", () => {
    expect(() => parseCode("pickup", qrPayload("recycler", "ABCD2345"))).toThrow("código de retirada");
    expect(() => parseCode("recycler", qrPayload("pickup", "ABCD2345"))).toThrow("código do reciclador");
    expect(() => parseCode("pickup", " - ")).toThrow("Informe um código");
  });
});

describe("simulador", () => {
  it("usa a mesma conta do servidor", () => {
    expect(simulateFC(20, { quantity_per_fenix: 1.5, fenix_per_unit: 1 })).toBe(13.33);
    expect(simulateFC(4, { quantity_per_fenix: 2, fenix_per_unit: 1 })).toBe(2);
    expect(simulateFC(5, { quantity_per_fenix: 0, fenix_per_unit: 1 })).toBe(0);
  });
  it("aceita vírgula e ignora texto inválido", () => {
    expect(parseQuantity("5,5")).toBe(5.5);
    expect([parseQuantity("abc"), parseQuantity("-2"), parseQuantity("")]).toEqual([0, 0, 0]);
  });
});

describe("níveis e conquistas", () => {
  it("calcula o avanço até o próximo nível", () => {
    expect(levelProgress(0)).toMatchObject({ current: "Iniciante", next: "Aprendiz", missingKg: 10, percent: 0 });
    expect(levelProgress(75)).toMatchObject({ current: "Intermediário", missingKg: 25, percent: 50 });
    expect(levelProgress(900)).toMatchObject({ current: "Mestre Eco", next: null, percent: 100 });
  });
  it("conta meses seguidos, inclusive na virada do ano", () => {
    expect(longestMonthStreak([at(2026, 11), at(2026, 12), at(2027, 1), at(2027, 1, 20), at(2027, 4)])).toBe(3);
    expect(longestMonthStreak([])).toBe(0);
  });
  it("não conta estorno nem bônus como entrega", () => {
    const list = achievements([tx(), tx({ category: "bonus" }), tx({ category: "estorno" }), tx({ type: "debit", category: "resgate" })], none);
    expect(list.find((a) => a.id === "ten")?.value).toBe(1);
    expect(list.filter((a) => a.done).map((a) => a.id)).toEqual(["first", "redeem"]);
  });
  it("soma na meta só a reciclagem do mês", () => {
    expect(recyclingFcInMonth([tx(), tx({ category: "bonus" }), tx({ created_at: at(2026, 11) })], "2026-12")).toBe(10);
  });
});

describe("relatórios", () => {
  it("usa o mês local, inclusive na última noite", () => {
    expect(monthKey(at(2026, 11, 30, 23))).toBe("2026-11");
    expect(lastMonths(3, new Date(2027, 0, 31))).toEqual(["2026-11", "2026-12", "2027-01"]);
  });
  it("monta a série mensal", () => {
    const rows = monthlySeries([tx(), tx({ type: "debit", category: "resgate", amount: 4 }), tx({ created_at: at(2020, 1) })], 2, new Date(2026, 11, 20));
    expect(rows).toEqual([{ month: "2026-11", recycled: 0, redeemed: 0 }, { month: "2026-12", recycled: 10, redeemed: 4 }]);
  });
  it("agrupa por ponto, com os sem ponto no fim", () => {
    const rows = byCollectionPoint([tx({ collection_point_id: null, amount: 99 }), tx(), tx({ user_id: "b", unit: "litros" }), tx({ category: "bonus" })], none);
    expect(rows.map((r) => r.id)).toEqual(["p1", null]);
    expect(rows[0]).toMatchObject({ fc: 20, deliveries: 2, recyclers: 2, totals: { kg: 5, L: 5 } });
  });
  it("prefere a unidade gravada no lançamento", () => {
    expect(recycledTotals([{ material: "Óleo antigo", weight_kg: 3, unit: "litros" }], none)).toEqual({ L: 3 });
  });
});
