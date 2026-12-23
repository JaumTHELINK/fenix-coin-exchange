import { describe, expect, it } from "vitest";
import { formatCoins, formatFC, formatNumber } from "@/lib/format";
import { matchesOrderFilters } from "@/lib/orders";
import { buildMaterialUnits, formatRecycled, normalizeUnit, recycledTotals } from "@/lib/recycling";
import { categoryLabel, normalizeCategory, statementCsv } from "@/lib/statement";

const units = buildMaterialUnits([
  { material: "Plástico", unit: "kg" },
  { material: "Óleo de cozinha", unit: "litros" },
  { material: "Vidro", unit: "und" },
]);
const tx = (over = {}) => ({
  id: "1", user_id: "u", type: "credit", amount: 1234.5, category: "reciclagem", description: "Reciclagem",
  material: "Plástico", weight_kg: 1200.5, collection_point_id: null, created_at: new Date(2026, 11, 22, 21, 30).toISOString(), ...over,
});

describe("formatação de valores", () => {
  it("usa vírgula decimal e duas casas nos Fênix Coins", () => {
    expect(formatFC(87.33)).toBe("87,33 FC");
    expect(formatFC("12.5")).toBe("12,50 FC");
    expect(formatCoins(1240.5)).toBe("1.240,50");
    expect(formatFC(null)).toBe("0,00 FC");
    expect(formatNumber(20)).toBe("20");
  });
});

describe("total reciclado", () => {
  it("não soma litros e unidades como quilos", () => {
    const totals = recycledTotals([
      { material: "Plástico", weight_kg: 10.5 },
      { material: "óleo de cozinha", weight_kg: 3 },
      { material: "Vidro", weight_kg: 4 },
      { material: null, weight_kg: null },
    ], units);
    expect(totals).toEqual({ kg: 10.5, L: 3, "un.": 4 });
    expect(formatRecycled(totals)).toEqual(["10,5 kg", "3 L", "4 un."]);
  });
  it("trata material desconhecido como kg e total vazio como zero", () => {
    expect(recycledTotals([{ material: "Antigo", weight_kg: 2 }], units)).toEqual({ kg: 2 });
    expect(formatRecycled({})).toEqual(["0 kg"]);
  });
  it("reconhece variações de unidade", () => {
    expect(["KG", "Quilos", "L", "litro", "und", "unidades", "m²"].map(normalizeUnit)).toEqual(["kg", "kg", "L", "L", "un.", "un.", "m²"]);
  });
});

describe("extrato", () => {
  it("encontra bônus com ou sem acento", () => {
    expect(normalizeCategory("Bônus")).toBe("bonus");
    expect(categoryLabel("bonus")).toBe("Bônus");
    expect(categoryLabel("outra")).toBe("outra");
  });
  it("exporta em formato aberto pelo Excel em português", () => {
    const [header, credit, debit] = statementCsv([tx(), tx({ type: "debit", amount: 5, category: "resgate", material: null, weight_kg: 0 })], units).split("\r\n");
    expect(header.startsWith("\uFEFFData;")).toBe(true);
    expect(credit).toBe('22/12/2026 21:30;"Reciclagem";Recebido;"Reciclagem";"Plástico";1200,5;kg;1234,50');
    expect(debit).toBe('22/12/2026 21:30;"Reciclagem";Gasto;"Resgate";"";;;-5,00');
  });
  it("neutraliza fórmulas e escapa aspas", () => {
    const csv = statementCsv([tx({ description: '=HYPERLINK("x")' })], units);
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
  });
});

describe("filtro de data dos pedidos", () => {
  it("usa o dia local, inclusive à noite", () => {
    const order = { created_at: new Date(2026, 11, 22, 23, 30).toISOString(), customer_name: "Ana", product_name: "Café", status: "pendente" as const };
    const filters = { client: "", product: "", status: "" };
    expect(matchesOrderFilters(order, { ...filters, date: "2026-12-22" })).toBe(true);
    expect(matchesOrderFilters(order, { ...filters, date: "2026-12-23" })).toBe(false);
  });
});
