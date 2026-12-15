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

import {
  buildBudgetHistory,
  getCajaChileBudgetHistory,
  getCajaChileBudgetOverview,
  saveCajaChileBudgets,
  shiftMonth,
  type BudgetSpendRow,
} from "./caja-chile-budgets";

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

const spend = (month: string, scope: BudgetSpendRow["money_scope"], categoryId: number, amount: number): BudgetSpendRow => ({
  month,
  money_scope: scope,
  category_id: String(categoryId),
  spent: String(amount),
});

describe("shiftMonth", () => {
  it("retrocede cruzando el cambio de año", () => {
    expect(shiftMonth("2027-01-01", -1)).toBe("2026-12");
    expect(shiftMonth("2027-01-01", -3)).toBe("2026-10");
    expect(shiftMonth("2026-12-01", 1)).toBe("2027-01");
  });
});

describe("buildBudgetHistory", () => {
  const limits = new Map([[1, 100000], [2, 50000]]);

  it("reparte el gasto del mes por ámbito y la suma por ámbito coincide con el total", () => {
    const history = buildBudgetHistory({
      currentMonthStart: "2026-12-01",
      firstMonth: "2026-01",
      limits,
      rows: [
        spend("2026-12", "personal", 1, 30000),
        spend("2026-12", "work", 1, 20000),
        spend("2026-12", "shared", 1, 5000),
        spend("2026-12", "personal", 2, 10000),
        spend("2026-12", "personal", 99, 777777), // sin presupuesto: se ignora
      ],
    });
    const comida = history.categories.find((category) => category.categoryId === 1);
    expect(comida?.byScope).toEqual({ personal: 30000, work: 20000, shared: 5000 });
    expect(comida?.spent).toBe(55000);
    expect(history.scopeTotals).toEqual({ personal: 40000, work: 20000, shared: 5000 });
    const totalByCategory = history.categories.reduce((total, category) => total + category.spent, 0);
    expect(Object.values(history.scopeTotals).reduce((total, value) => total + value, 0)).toBe(totalByCategory);
  });

  it("un mes cerrado sin gasto cuenta como cero y baja el promedio", () => {
    const history = buildBudgetHistory({
      currentMonthStart: "2026-12-01",
      firstMonth: "2026-01",
      limits: new Map([[1, 100000]]),
      rows: [spend("2026-11", "personal", 1, 60000), spend("2026-09", "personal", 1, 30000)],
    });
    // octubre no tiene filas: 60000 + 0 + 30000 entre 3 meses
    expect(history.categories[0]).toMatchObject({ previousMonth: 60000, average: 30000, averageMonths: 3 });
  });

  it("no cuenta los meses anteriores al primer movimiento de la cuenta", () => {
    const history = buildBudgetHistory({
      currentMonthStart: "2026-12-01",
      firstMonth: "2026-11",
      limits: new Map([[1, 100000]]),
      rows: [spend("2026-11", "personal", 1, 60000)],
    });
    expect(history.categories[0]).toMatchObject({ previousMonth: 60000, average: 60000, averageMonths: 1 });
  });

  it("sin historial devuelve null, no cero", () => {
    const history = buildBudgetHistory({ currentMonthStart: "2026-12-01", firstMonth: "2026-12", limits: new Map([[1, 1]]), rows: [] });
    expect(history.categories[0]).toMatchObject({ previousMonth: null, average: null, averageMonths: 0, spent: 0 });
    const empty = buildBudgetHistory({ currentMonthStart: "2026-12-01", firstMonth: null, limits: new Map([[1, 1]]), rows: [] });
    expect(empty.categories[0].average).toBeNull();
  });

  it("en enero el mes anterior es diciembre del año previo", () => {
    const history = buildBudgetHistory({
      currentMonthStart: "2027-01-01",
      firstMonth: "2026-06",
      limits: new Map([[1, 100000]]),
      rows: [spend("2026-12", "work", 1, 40000), spend("2027-01", "work", 1, 5000)],
    });
    expect(history.categories[0]).toMatchObject({ spent: 5000, previousMonth: 40000 });
    expect(history.previousMonthLabel).toMatch(/diciembre/i);
  });
});

describe("getCajaChileBudgetHistory", () => {
  it("devuelve null si Caja Chile no usa PostgreSQL", async () => {
    process.env.CASH_CHILE_DATA_SOURCE = "sheets";
    expect(await getCajaChileBudgetHistory()).toBeNull();
    expect(queries).toEqual([]);
  });

  it("consulta tres meses cerrados más el actual con la hora de Chile", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2027-01-01T02:00:00Z")); // aún 31 de diciembre en Santiago
    responder = (sql) => {
      if (sql.includes("MIN(transaction.occurred_on)")) return { rows: [{ first_month: "2026-01" }] };
      if (sql.includes("cash_category_budgets")) return { rows: [{ category_id: "1", monthly_limit: "100000" }] };
      return { rows: [{ month: "2026-12", money_scope: "work", category_id: "1", spent: "25000" }] };
    };
    const history = await getCajaChileBudgetHistory();
    const spendQuery = queries.find((query) => query.sql.includes("GROUP BY 1, 2, 3"));
    expect(spendQuery?.params).toEqual(["caja-chile", "2026-09-01", "2026-12-01"]);
    expect(history?.categories[0]).toMatchObject({ spent: 25000, byScope: { personal: 0, work: 25000, shared: 0 } });
  });
});
