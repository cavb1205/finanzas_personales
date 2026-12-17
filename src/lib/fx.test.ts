import { describe, expect, it } from "vitest";
import { parseUsdRates, toUsd } from "./fx";

describe("parseUsdRates", () => {
  it("lee CLP y COP de una respuesta válida", () => {
    const rates = parseUsdRates({ result: "success", rates: { CLP: 1000, COP: 4000 }, time_last_update_utc: "Thu, 17 Dec 2026 00:02:32 +0000" });
    expect(rates).toEqual({ clp: 1000, cop: 4000, updatedAt: "2026-12-17T00:02:32.000Z" });
  });
  it("rechaza respuestas con error o sin una de las monedas", () => {
    expect(parseUsdRates({ result: "error" })).toBeNull();
    expect(parseUsdRates({ result: "success", rates: { CLP: 1000 } })).toBeNull();
    expect(parseUsdRates(null)).toBeNull();
  });
});

describe("toUsd", () => {
  it("convierte y evita dividir por cero", () => {
    expect(toUsd(2000, 1000)).toBe(2);
    expect(toUsd(2000, 0)).toBe(0);
  });
});
