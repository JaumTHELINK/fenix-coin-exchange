import { describe, expect, it } from "vitest";
import { canCancel, formatDay, isFinished, localDay, mobileDiscount, toItems, totalFC, type MaterialRate } from "@/lib/collections";
import { byCollectionPoint, MOBILE_POINT, type ReportTx } from "@/lib/reports";

const rate = (id: string, quantity: number): MaterialRate => ({ id, material: id, unit: "kg", examples: "", quantity_per_fenix: quantity, fenix_per_unit: 1 });

describe("coleta móvel", () => {
  it("compara o preço móvel com o do ponto fixo", () => {
    expect(mobileDiscount(rate("a", 1.5), rate("a", 3))).toBeCloseTo(50);
    expect(mobileDiscount(rate("a", 1.5), rate("a", 1.5))).toBeCloseTo(0);
    expect(mobileDiscount(rate("a", 1.5), rate("a", 1))).toBeLessThan(0);
  });
  it("soma e envia só materiais com quantidade válida", () => {
    const rates = [rate("a", 3), rate("b", 4), rate("c", 1)];
    const typed = { a: "10", b: "2,5", c: "abc" };
    expect(totalFC(rates, typed)).toBe(3.96);
    expect(toItems(rates, typed)).toEqual([{ material_id: "a", quantity: 10 }, { material_id: "b", quantity: 2.5 }]);
  });
  it("trata datas sem deslocar o dia", () => {
    expect(formatDay("2026-12-31")).toBe("31/12/2026");
    expect(localDay(1, new Date(2026, 11, 31, 23, 30))).toBe("2027-01-01");
  });
  it("só permite cancelar antes da pesagem", () => {
    expect(canCancel({ status: "a_caminho" })).toBe(true);
    expect(canCancel({ status: "aguardando_confirmacao" })).toBe(false);
    expect(isFinished({ status: "cancelado" })).toBe(true);
  });
  it("agrupa a coleta móvel no relatório e conta cada visita uma vez", () => {
    const tx = (over: Partial<ReportTx>): ReportTx => ({
      user_id: "u", type: "credit", amount: 2, category: "reciclagem", description: "", material: "Plástico", weight_kg: 6, unit: "kg",
      collection_point_id: null, recorded_by: "c", collection_request_id: "r1", created_at: "2026-12-10T12:00:00Z", ...over,
    });
    const rows = byCollectionPoint([tx({}), tx({ material: "Vidro" }), tx({ collection_request_id: null })], new Map());
    expect(rows.map((r) => [r.id, r.deliveries, r.fc])).toEqual([[MOBILE_POINT, 1, 4], [null, 1, 2]]);
  });
});
