import { describe, expect, it } from "vitest";
import { monthToDate, parseFecha, previousMonth, sumCategory } from "./home-summary";

const rows = [
  { fecha: "05/12/2026", categoria: "Sueldo", ingreso: 1000, gasto: 0 },
  { fecha: "2026-12-20", categoria: "Comida", ingreso: 0, gasto: 300 },
  { fecha: "10/11/2026", categoria: "Comida", ingreso: 0, gasto: 200 },
  { fecha: "29/11/2026", categoria: "Comida", ingreso: 0, gasto: 900 },
  { fecha: "15/12/2026", categoria: "Cuota de inmueble", ingreso: 0, gasto: 500 },
];

describe("parseFecha", () => {
  it("lee DD/MM/YYYY y YYYY-MM-DD", () => {
    expect(parseFecha("05/12/2026")).toEqual({ year: 2026, month: 12, day: 5 });
    expect(parseFecha("2026-12-05")).toEqual({ year: 2026, month: 12, day: 5 });
  });
  it("devuelve null si no es una fecha", () => {
    expect(parseFecha("hoy")).toBeNull();
  });
});

describe("monthToDate", () => {
  it("suma solo el mes pedido hasta el día indicado", () => {
    expect(monthToDate(rows, 2026, 11, 15)).toEqual({ income: 0, expense: 200, balance: -200 });
  });
  it("incluye el día límite", () => {
    expect(monthToDate(rows, 2026, 12, 5).income).toBe(1000);
  });
  it("excluye una categoría cuando se pide", () => {
    expect(monthToDate(rows, 2026, 12, 31, { excludeCategory: "Cuota de inmueble" }).expense).toBe(300);
  });
  it("limita el día al último del mes (31 contra noviembre)", () => {
    expect(monthToDate(rows, 2026, 11, 31).expense).toBe(1100);
  });
});

describe("previousMonth y sumCategory", () => {
  it("retrocede el año en enero", () => {
    expect(previousMonth(2027, 1)).toEqual({ year: 2026, month: 12 });
    expect(previousMonth(2026, 12)).toEqual({ year: 2026, month: 11 });
  });
  it("suma el gasto de una categoría en el mes", () => {
    expect(sumCategory(rows, 2026, 12, "Cuota de inmueble")).toBe(500);
    expect(sumCategory(rows, 2026, 11, "Cuota de inmueble")).toBe(0);
  });
});
