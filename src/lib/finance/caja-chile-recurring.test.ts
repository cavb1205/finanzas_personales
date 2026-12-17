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
  buildOccurrences,
  completeCajaChileRecurringOccurrence,
  nextOccurrence,
  type CajaChileRecurringRule,
} from "./caja-chile-recurring";

function rule(overrides: Partial<CajaChileRecurringRule> = {}): CajaChileRecurringRule {
  return {
    id: 1,
    categoryId: 10,
    categoryName: "Arriendo",
    categorySlug: "arriendo",
    movementKind: "expense",
    moneyScope: "personal",
    description: "Arriendo",
    amount: 500000,
    dayOfMonth: 5,
    isActive: true,
    nextOccurrence: "2026-12-05",
    ...overrides,
  };
}

describe("nextOccurrence", () => {
  afterEach(() => vi.useRealTimers());

  it("devuelve el día de hoy si coincide", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-15T15:00:00Z"));
    expect(nextOccurrence(15)).toBe("2026-12-15");
  });

  it("pasa al mes siguiente si el día ya pasó", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-15T15:00:00Z"));
    expect(nextOccurrence(5)).toBe("2027-01-05");
  });

  it("se queda en el mes actual si el día aún no llega", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-15T15:00:00Z"));
    expect(nextOccurrence(28)).toBe("2026-12-28");
  });

  it("usa la fecha de Santiago aunque en UTC ya sea el día siguiente", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2027-01-01T02:00:00Z")); // 31 de diciembre, 23:00 en Santiago
    expect(nextOccurrence(31)).toBe("2026-12-31");
  });
});

describe("buildOccurrences", () => {
  it("genera una ocurrencia por mes dentro de la ventana y las ordena por fecha", () => {
    const result = buildOccurrences(
      [rule({ id: 1, dayOfMonth: 20, description: "B" }), rule({ id: 2, dayOfMonth: 5, description: "A" })],
      new Map(),
      new Date(2026, 11, 8),
      new Date(2027, 0, 7)
    );
    expect(result.map((item) => `${item.ruleId}:${item.occurrenceOn}`)).toEqual([
      "1:2026-12-20",
      "2:2027-01-05",
    ]);
  });

  it("incluye los bordes de la ventana y excluye lo que queda fuera", () => {
    const result = buildOccurrences([rule({ dayOfMonth: 8 })], new Map(), new Date(2026, 11, 8), new Date(2027, 0, 8));
    expect(result.map((item) => item.occurrenceOn)).toEqual(["2026-12-08", "2027-01-08"]);
    const outside = buildOccurrences([rule({ dayOfMonth: 7 })], new Map(), new Date(2026, 11, 8), new Date(2027, 0, 6));
    expect(outside).toEqual([]);
  });

  it("marca como pagada la ocurrencia ya registrada y solo esa", () => {
    const result = buildOccurrences(
      [rule({ dayOfMonth: 10 })],
      new Map([["1:2026-12-10", 99]]),
      new Date(2026, 11, 1),
      new Date(2027, 0, 31)
    );
    expect(result.map((item) => [item.occurrenceOn, item.status, item.transactionId])).toEqual([
      ["2026-12-10", "paid", 99],
      ["2027-01-10", "pending", undefined],
    ]);
  });

  it("ignora las plantillas pausadas", () => {
    const result = buildOccurrences([rule({ isActive: false })], new Map(), new Date(2026, 11, 1), new Date(2027, 0, 31));
    expect(result).toEqual([]);
  });

  it("cruza el cambio de año sin saltarse ni duplicar meses", () => {
    const result = buildOccurrences([rule({ dayOfMonth: 1 })], new Map(), new Date(2026, 10, 15), new Date(2027, 1, 15));
    expect(result.map((item) => item.occurrenceOn)).toEqual(["2026-12-01", "2027-01-01", "2027-02-01"]);
  });
});

describe("completeCajaChileRecurringOccurrence", () => {
  const ruleRow = {
    id: "1",
    account_id: "7",
    category_id: "10",
    category_name: "Arriendo",
    category_slug: "arriendo",
    movement_kind: "expense",
    money_scope: "personal",
    description: "Arriendo",
    amount: "500000",
    day_of_month: 5,
    is_active: true,
  };
  let existingOccurrence = false;

  beforeEach(() => {
    process.env.CASH_CHILE_DATA_SOURCE = "postgres";
    queries.length = 0;
    release.mockClear();
    existingOccurrence = false;
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-15T15:00:00Z"));
    responder = (sql) => {
      if (sql.includes("FROM cash_recurring_rules AS rule")) return { rows: [ruleRow] };
      if (sql.includes("FROM cash_recurring_rule_occurrences")) return { rows: existingOccurrence ? [{ id: "1" }] : [] };
      if (sql.includes("INSERT INTO cash_transactions")) return { rows: [{ id: "555" }] };
      return { rows: [] };
    };
  });

  afterEach(() => {
    vi.useRealTimers();
    delete process.env.CASH_CHILE_DATA_SOURCE;
  });

  const statements = () => queries.map((query) => query.sql.trim().split(/\s+/).slice(0, 3).join(" "));

  it("registra el movimiento y la ocurrencia dentro de una transacción", async () => {
    await completeCajaChileRecurringOccurrence({ ruleId: 1, occurrenceOn: "2026-12-05" });
    expect(statements()[0]).toBe("BEGIN");
    expect(statements().at(-1)).toBe("COMMIT");
    const insertTransaction = queries.find((query) => query.sql.includes("INSERT INTO cash_transactions"));
    expect(insertTransaction?.params).toEqual(["7", "2026-12-05", "expense", "Arriendo", "10", "personal", "Arriendo", "500000"]);
    const insertOccurrence = queries.find((query) => query.sql.includes("INSERT INTO cash_recurring_rule_occurrences"));
    expect(insertOccurrence?.params).toEqual([1, "2026-12-05", "555"]);
    expect(release).toHaveBeenCalledTimes(1);
  });

  it("acepta registrar la ocurrencia de hoy", async () => {
    await expect(completeCajaChileRecurringOccurrence({ ruleId: 1, occurrenceOn: "2026-12-05" })).resolves.toBeUndefined();
    vi.setSystemTime(new Date(2026, 11, 5, 8));
    await expect(completeCajaChileRecurringOccurrence({ ruleId: 1, occurrenceOn: "2026-12-05" })).resolves.toBeUndefined();
  });

  it("rechaza fechas futuras sin tocar la base de datos", async () => {
    await expect(completeCajaChileRecurringOccurrence({ ruleId: 1, occurrenceOn: "2026-12-16" })).rejects.toThrow("ya llegó");
    expect(queries).toEqual([]);
  });

  it("bloquea el duplicado por plantilla y fecha, y revierte", async () => {
    existingOccurrence = true;
    await expect(completeCajaChileRecurringOccurrence({ ruleId: 1, occurrenceOn: "2026-12-05" })).rejects.toThrow("ya fue registrado");
    expect(statements()).toContain("ROLLBACK");
    expect(statements()).not.toContain("COMMIT");
    expect(queries.some((query) => query.sql.includes("INSERT INTO cash_transactions"))).toBe(false);
    expect(release).toHaveBeenCalledTimes(1);
  });

  it("rechaza una fecha que no corresponde al día de la plantilla", async () => {
    await expect(completeCajaChileRecurringOccurrence({ ruleId: 1, occurrenceOn: "2026-12-06" })).rejects.toThrow("no corresponde");
    expect(statements()).toContain("ROLLBACK");
  });

  it("rechaza plantillas pausadas o inexistentes", async () => {
    responder = (sql) => (sql.includes("FROM cash_recurring_rules AS rule") ? { rows: [{ ...ruleRow, is_active: false }] } : { rows: [] });
    await expect(completeCajaChileRecurringOccurrence({ ruleId: 1, occurrenceOn: "2026-12-05" })).rejects.toThrow("no está disponible");
    responder = () => ({ rows: [] });
    await expect(completeCajaChileRecurringOccurrence({ ruleId: 9, occurrenceOn: "2026-12-05" })).rejects.toThrow("no está disponible");
  });

  it("revierte si falla la inserción de la ocurrencia", async () => {
    responder = (sql) => {
      if (sql.includes("INSERT INTO cash_recurring_rule_occurrences")) throw new Error("duplicate key");
      if (sql.includes("FROM cash_recurring_rules AS rule")) return { rows: [ruleRow] };
      if (sql.includes("INSERT INTO cash_transactions")) return { rows: [{ id: "555" }] };
      return { rows: [] };
    };
    await expect(completeCajaChileRecurringOccurrence({ ruleId: 1, occurrenceOn: "2026-12-05" })).rejects.toThrow("duplicate key");
    expect(statements()).toContain("ROLLBACK");
    expect(statements()).not.toContain("COMMIT");
    expect(release).toHaveBeenCalledTimes(1);
  });

  it("exige PostgreSQL como fuente de datos", async () => {
    process.env.CASH_CHILE_DATA_SOURCE = "sheets";
    await expect(completeCajaChileRecurringOccurrence({ ruleId: 1, occurrenceOn: "2026-12-05" })).rejects.toThrow("requieren PostgreSQL");
  });
});
