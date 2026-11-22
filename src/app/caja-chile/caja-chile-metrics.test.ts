import { describe, expect, it } from "vitest";
import type { CashTransaction } from "@/lib/finance/types";
import { buildCajaChileShortTermSnapshot } from "./caja-chile-metrics";

function movement(fecha: string, ingreso: number, gasto: number, categoria = "General"): CashTransaction {
  return { fecha, categoria, descripcion: "Movimiento de prueba", ingreso, gasto };
}

describe("Caja Chile short-term control", () => {
  it("uses America/Santiago for today and compares equivalent week ranges", () => {
    const snapshot = buildCajaChileShortTermSnapshot(
      [
        movement("27/07/2026", 200_000, 150_000, "Comida"),
        movement("20/07/2026", 0, 100_000, "Transporte"),
        movement("19/07/2026", 0, 900_000, "Fuera de la semana"),
      ],
      { configuredCount: 1, totalLimit: 310_000, totalSpent: 300_000 },
      new Date("2026-07-28T01:30:00.000Z")
    );

    expect(snapshot.today.key).toBe("2026-07-27");
    expect(snapshot.today.gastos).toBe(150_000);
    expect(snapshot.week.startKey).toBe("2026-07-27");
    expect(snapshot.week.gastos).toBe(150_000);
    expect(snapshot.week.gastoVsPreviousComparable).toBe(0.5);
    expect(snapshot.week.primaryCategory).toBe("Comida");
    expect(snapshot.budgetPacing).toMatchObject({ expectedSpent: 270_000, differenceAgainstPace: 30_000 });
  });

  it("does not invent a prior-week comparison when there was no prior expense", () => {
    const snapshot = buildCajaChileShortTermSnapshot(
      [movement("27/07/2026", 0, 10_000)],
      null,
      new Date("2026-07-27T15:00:00.000Z")
    );

    expect(snapshot.week.gastoVsPreviousComparable).toBeNull();
    expect(snapshot.budgetPacing).toBeNull();
  });
});
