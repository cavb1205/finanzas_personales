import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const queries: Array<{ sql: string; params?: unknown[] }> = [];
let responder: (sql: string, params?: unknown[]) => { rows: unknown[] } = () => ({ rows: [] });
const release = vi.fn();

vi.mock("@/lib/db", () => ({
  getDatabasePool: () => ({
    query: async (sql: string, params?: unknown[]) => {
      queries.push({ sql, params });
      return responder(sql, params);
    },
    connect: async () => ({
      query: async (sql: string, params?: unknown[]) => {
        queries.push({ sql, params });
        return responder(sql, params);
      },
      release,
    }),
  }),
}));

import { getCajaChileBudgetOverview, saveCajaChileBudgets } from "./caja-chile-budgets";

const row = (id: number, name: string, limit: string | null, spent: string) => ({
  category_id: String(id),
  slug: name.toLowerCase(),
  name,
  group_name: "Hogar",
  monthly_limit: limit,
  spent,
});

beforeEach(() => {
  process.env.CASH_CHILE_DATA_SOURCE = "postgres";
  queries.length = 0;
  release.mockClear();
  responder = () => ({ rows: [] });
});

afterEach(() => {
  vi.useRealTimers();
  delete process.env.CASH_CHILE_DATA_SOURCE;
});

describe("getCajaChileBudgetOverview", () => {
  it("devuelve null si Caja Chile no usa PostgreSQL", async () => {
    process.env.CASH_CHILE_DATA_SOURCE = "sheets";
    expect(await getCajaChileBudgetOverview()).toBeNull();
    expect(queries).toEqual([]);
  });

  it("calcula uso, restante, totales y alertas desde el 80 %, de mayor a menor", async () => {
    responder = () => ({
      rows: [
        row(1, "Comida", "100000", "79999"),
        row(2, "Arriendo", "500000", "500000"),
        row(3, "Transporte", "50000", "60000"),
        row(4, "Ocio", null, "30000"),
        row(5, "Salud", "200000", "160000"),
      ],
    });
    const overview = await getCajaChileBudgetOverview();
    expect(overview?.configuredCount).toBe(4);
    expect(overview?.totalLimit).toBe(850000);
    expect(overview?.totalSpent).toBe(799999);
    expect(overview?.remaining).toBe(50001);
    expect(overview?.alerts.map((category) => category.name)).toEqual(["Transporte", "Arriendo", "Salud"]);
    const transporte = overview?.categories.find((category) => category.name === "Transporte");
    expect(transporte?.usage).toBeCloseTo(1.2);
    expect(transporte?.remaining).toBe(-10000);
  });

  it("deja sin límite ni uso a las categorías sin presupuesto y las excluye de los totales", async () => {
    responder = () => ({ rows: [row(4, "Ocio", null, "30000")] });
    const overview = await getCajaChileBudgetOverview();
    expect(overview?.categories[0]).toMatchObject({ monthlyLimit: null, remaining: null, usage: null, spent: 30000 });
    expect(overview).toMatchObject({ configuredCount: 0, totalLimit: 0, totalSpent: 0, remaining: 0, alerts: [] });
  });

  it("usa el mes de Chile aunque en UTC ya sea el mes siguiente", async () => {
    vi.useFakeTimers();
    // 1 de enero 02:00 UTC = 31 de diciembre 23:00 en Santiago (verano, UTC-3)
    vi.setSystemTime(new Date("2027-01-01T02:00:00Z"));
    const overview = await getCajaChileBudgetOverview();
    expect(queries[0].params).toEqual(["caja-chile", "2026-12-01"]);
    expect(overview?.monthLabel).toMatch(/diciembre/i);
  });
});

describe("saveCajaChileBudgets", () => {
  const statements = () => queries.map((query) => query.sql.trim().split(/\s+/).slice(0, 3).join(" "));

  beforeEach(() => {
    responder = (sql) => {
      if (sql.includes("FROM accounts")) return { rows: [{ id: "7" }] };
      if (sql.includes("FROM cash_categories")) return { rows: [{ id: "1" }] };
      return { rows: [] };
    };
  });

  it("inserta o actualiza los límites positivos y borra los de monto cero", async () => {
    await saveCajaChileBudgets([
      { categoryId: 1, monthlyLimit: 100000 },
      { categoryId: 2, monthlyLimit: 0 },
    ]);
    const upsert = queries.find((query) => query.sql.includes("ON CONFLICT"));
    expect(upsert?.params).toEqual(["7", 1, 100000]);
    const removal = queries.find((query) => query.sql.includes("DELETE FROM cash_category_budgets"));
    expect(removal?.params).toEqual(["7", 2]);
    expect(statements()[0]).toBe("BEGIN");
    expect(statements().at(-1)).toBe("COMMIT");
    expect(release).toHaveBeenCalledTimes(1);
  });

  it("revierte todo si una categoría no es válida", async () => {
    responder = (sql) => {
      if (sql.includes("FROM accounts")) return { rows: [{ id: "7" }] };
      return { rows: [] };
    };
    await expect(saveCajaChileBudgets([{ categoryId: 99, monthlyLimit: 100000 }])).rejects.toThrow("no es válida");
    expect(statements()).toContain("ROLLBACK");
    expect(statements()).not.toContain("COMMIT");
    expect(queries.some((query) => query.sql.includes("ON CONFLICT"))).toBe(false);
    expect(release).toHaveBeenCalledTimes(1);
  });

  it("revierte si no existe la cuenta Caja Chile", async () => {
    responder = () => ({ rows: [] });
    await expect(saveCajaChileBudgets([{ categoryId: 1, monthlyLimit: 1 }])).rejects.toThrow("No se encontró la cuenta");
    expect(statements()).toContain("ROLLBACK");
  });

  it("exige PostgreSQL como fuente de datos", async () => {
    process.env.CASH_CHILE_DATA_SOURCE = "sheets";
    await expect(saveCajaChileBudgets([])).rejects.toThrow("PostgreSQL");
    expect(queries).toEqual([]);
  });
});
