import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const queries: Array<{ sql: string; params?: unknown[] }> = [];
let responder: (sql: string, params?: unknown[]) => { rows: unknown[]; rowCount?: number } = () => ({ rows: [] });

vi.mock("@/lib/db", () => ({
  getDatabasePool: () => ({
    query: async (sql: string, params?: unknown[]) => {
      queries.push({ sql, params });
      return responder(sql, params);
    },
  }),
}));

import { cajaChileAlertSettingsSchema } from "@/lib/schemas";
import { getCajaChileBudgetOverview } from "./caja-chile-budgets";
import {
  DEFAULT_ALERT_SETTINGS,
  getCajaChileAlertSettings,
  saveCajaChileAlertSettings,
} from "./caja-chile-alert-settings";

beforeEach(() => {
  process.env.CASH_CHILE_DATA_SOURCE = "postgres";
  queries.length = 0;
  responder = () => ({ rows: [] });
});

afterEach(() => {
  delete process.env.CASH_CHILE_DATA_SOURCE;
});

describe("getCajaChileAlertSettings", () => {
  it("usa los valores que la app tenía antes de que fueran configurables", () => {
    expect(DEFAULT_ALERT_SETTINGS).toMatchObject({ budgetThresholdPct: 80, unusualSpendThresholdPct: 30 });
  });

  it("devuelve los valores por defecto sin consultar si no hay PostgreSQL", async () => {
    process.env.CASH_CHILE_DATA_SOURCE = "sheets";
    expect(await getCajaChileAlertSettings()).toEqual(DEFAULT_ALERT_SETTINGS);
    expect(queries).toEqual([]);
  });

  it("devuelve los valores por defecto si todavía no hay fila guardada", async () => {
    expect(await getCajaChileAlertSettings()).toEqual(DEFAULT_ALERT_SETTINGS);
  });

  it("devuelve los valores por defecto si la migración aún no se aplicó (tabla inexistente)", async () => {
    responder = () => {
      throw Object.assign(new Error('relation "cash_alert_settings" does not exist'), { code: "42P01" });
    };
    expect(await getCajaChileAlertSettings()).toEqual(DEFAULT_ALERT_SETTINGS);
  });

  it("propaga cualquier otro error de la base de datos", async () => {
    responder = () => {
      throw Object.assign(new Error("connection refused"), { code: "ECONNREFUSED" });
    };
    await expect(getCajaChileAlertSettings()).rejects.toThrow("connection refused");
  });

  it("convierte la fila guardada", async () => {
    responder = () => ({
      rows: [{
        budget_alert_enabled: false,
        budget_threshold_pct: 90,
        deficit_alert_enabled: true,
        unusual_spend_enabled: false,
        unusual_spend_threshold_pct: 50,
        recurring_alert_enabled: true,
      }],
    });
    expect(await getCajaChileAlertSettings()).toEqual({
      budgetAlertEnabled: false,
      budgetThresholdPct: 90,
      deficitAlertEnabled: true,
      unusualSpendEnabled: false,
      unusualSpendThresholdPct: 50,
      recurringAlertEnabled: true,
    });
  });
});

describe("saveCajaChileAlertSettings", () => {
  it("guarda con un upsert por cuenta y pasa los seis valores en orden", async () => {
    responder = () => ({ rows: [], rowCount: 1 });
    await saveCajaChileAlertSettings({ ...DEFAULT_ALERT_SETTINGS, budgetThresholdPct: 90, recurringAlertEnabled: false });
    expect(queries[0].sql).toContain("ON CONFLICT (account_id) DO UPDATE");
    expect(queries[0].params).toEqual(["caja-chile", true, 90, true, true, 30, false]);
  });

  it("explica que falta la migración si la tabla no existe", async () => {
    responder = () => {
      throw Object.assign(new Error('relation "cash_alert_settings" does not exist'), { code: "42P01" });
    };
    await expect(saveCajaChileAlertSettings(DEFAULT_ALERT_SETTINGS)).rejects.toThrow("migración");
  });

  it("falla si no existe la cuenta Caja Chile", async () => {
    responder = () => ({ rows: [], rowCount: 0 });
    await expect(saveCajaChileAlertSettings(DEFAULT_ALERT_SETTINGS)).rejects.toThrow("No se encontró la cuenta");
  });

  it("exige PostgreSQL", async () => {
    process.env.CASH_CHILE_DATA_SOURCE = "sheets";
    await expect(saveCajaChileAlertSettings(DEFAULT_ALERT_SETTINGS)).rejects.toThrow("PostgreSQL");
    expect(queries).toEqual([]);
  });
});

describe("cajaChileAlertSettingsSchema", () => {
  const valid = { ...DEFAULT_ALERT_SETTINGS };

  it("acepta los valores por defecto y los bordes", () => {
    expect(cajaChileAlertSettingsSchema.safeParse(valid).success).toBe(true);
    expect(cajaChileAlertSettingsSchema.safeParse({ ...valid, budgetThresholdPct: 50, unusualSpendThresholdPct: 200 }).success).toBe(true);
    expect(cajaChileAlertSettingsSchema.safeParse({ ...valid, budgetThresholdPct: 99, unusualSpendThresholdPct: 10 }).success).toBe(true);
  });

  it("rechaza umbrales fuera de rango, decimales y campos desconocidos", () => {
    expect(cajaChileAlertSettingsSchema.safeParse({ ...valid, budgetThresholdPct: 49 }).success).toBe(false);
    expect(cajaChileAlertSettingsSchema.safeParse({ ...valid, budgetThresholdPct: 100 }).success).toBe(false);
    expect(cajaChileAlertSettingsSchema.safeParse({ ...valid, unusualSpendThresholdPct: 9 }).success).toBe(false);
    expect(cajaChileAlertSettingsSchema.safeParse({ ...valid, unusualSpendThresholdPct: 201 }).success).toBe(false);
    expect(cajaChileAlertSettingsSchema.safeParse({ ...valid, budgetThresholdPct: 80.5 }).success).toBe(false);
    expect(cajaChileAlertSettingsSchema.safeParse({ ...valid, extra: 1 }).success).toBe(false);
    expect(cajaChileAlertSettingsSchema.safeParse({ ...valid, budgetAlertEnabled: "si" }).success).toBe(false);
  });
});

describe("umbral configurable en el presupuesto", () => {
  const rows = [
    { category_id: "1", slug: "a", name: "A", group_name: "G", monthly_limit: "100000", spent: "85000" },
    { category_id: "2", slug: "b", name: "B", group_name: "G", monthly_limit: "100000", spent: "95000" },
  ];

  beforeEach(() => {
    responder = () => ({ rows });
  });

  it("sin opciones conserva el 80 %", async () => {
    const overview = await getCajaChileBudgetOverview();
    expect(overview?.alertThreshold).toBe(0.8);
    expect(overview?.alerts.map((category) => category.name)).toEqual(["B", "A"]);
  });

  it("un umbral de 90 % deja solo la categoría que lo alcanza", async () => {
    const overview = await getCajaChileBudgetOverview({ threshold: 0.9 });
    expect(overview?.alerts.map((category) => category.name)).toEqual(["B"]);
  });

  it("con el aviso desactivado no hay alertas, pero siguen los totales", async () => {
    const overview = await getCajaChileBudgetOverview({ threshold: 0.5, enabled: false });
    expect(overview?.alerts).toEqual([]);
    expect(overview?.alertsEnabled).toBe(false);
    expect(overview?.totalSpent).toBe(180000);
  });
});
