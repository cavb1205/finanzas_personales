import { describe, expect, it } from "vitest";
import { buildTreasuryMovementDeltas } from "./treasury-movement-deltas";

describe("treasury movement corrections", () => {
  it("reverses the previous output before applying the corrected output", () => {
    const deltas = buildTreasuryMovementDeltas(
      { occurredOn: "2026-07-30", movementType: "loan", sourceType: "bank_account", sourceId: 1, destinationType: null, destinationId: null, amount: 50_000, description: "Préstamo" },
      { occurredOn: "2026-07-30", movementType: "expense", sourceType: "route_cash", sourceId: 2, destinationType: null, destinationId: null, amount: 20_000, description: "Gasto" }
    );

    expect(Object.fromEntries(deltas.bankAccounts)).toEqual({ 1: 50_000 });
    expect(Object.fromEntries(deltas.routeCash)).toEqual({ 2: -20_000 });
  });

  it("reconciles both sides when correcting an internal transfer", () => {
    const deltas = buildTreasuryMovementDeltas(
      { occurredOn: "2026-07-30", movementType: "transfer", sourceType: "bank_account", sourceId: 1, destinationType: "route_cash", destinationId: 2, amount: 100_000, description: "Retiro" },
      { occurredOn: "2026-07-30", movementType: "transfer", sourceType: "bank_account", sourceId: 1, destinationType: "bank_account", destinationId: 3, amount: 90_000, description: "Traslado corregido" }
    );

    expect(Object.fromEntries(deltas.bankAccounts)).toEqual({ 1: 10_000, 3: 90_000 });
    expect(Object.fromEntries(deltas.routeCash)).toEqual({ 2: -100_000 });
  });
});
