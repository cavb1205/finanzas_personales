import { describe, expect, it } from "vitest";
import { buildPortfolioPositions, type PortfolioOperation } from "./portfolio";

function operation(overrides: Partial<PortfolioOperation>): PortfolioOperation {
  return {
    id: 1,
    brokerId: 1,
    brokerName: "Broker",
    assetId: 1,
    assetSymbol: "TEST",
    assetMarketSymbol: "TEST",
    assetName: "Activo de prueba",
    assetType: "stock",
    occurredOn: "2026-01-01",
    operationType: "buy",
    quantity: 1,
    unitPrice: 100,
    grossAmount: 100,
    feeAmount: 0,
    notes: "",
    version: 1,
    ...overrides,
  };
}

describe("portfolio positions", () => {
  it("preserves the exact BTC purchase amount instead of rounding to cents", () => {
    const [position] = buildPortfolioPositions([operation({
      assetSymbol: "BTC", quantity: 0.003028, unitPrice: 85168,
      grossAmount: 257.888704,
    })]);
    expect(position.quantity).toBe(0.003028);
    expect(position.costBasis).toBe(257.888704);
    expect(position.averagePurchasePrice).toBe(85168);
  });
  it("uses FIFO cost basis and separates realized gain from open holdings", () => {
    const positions = buildPortfolioPositions([
      operation({ id: 1, occurredOn: "2026-01-01", quantity: 2, grossAmount: 200 }),
      operation({ id: 2, occurredOn: "2026-02-01", quantity: 3, grossAmount: 360 }),
      operation({ id: 3, occurredOn: "2026-03-01", operationType: "sell", quantity: 3, grossAmount: 390 }),
    ]);

    expect(positions).toEqual([
      expect.objectContaining({ quantity: 2, costBasis: 240, realizedGain: 70, totalBought: 560, totalSold: 390 }),
    ]);
  });

  it("rejects a sale that would create a negative holding", () => {
    expect(() => buildPortfolioPositions([
      operation({ id: 1, operationType: "sell", quantity: 1, grossAmount: 100 }),
    ])).toThrow("supera las unidades disponibles");
  });

  it("keeps dividends and fees outside the open cost basis", () => {
    const positions = buildPortfolioPositions([
      operation({ id: 1, quantity: 1, grossAmount: 100, feeAmount: 2 }),
      operation({ id: 2, operationType: "dividend", quantity: 0, unitPrice: null, grossAmount: 8, feeAmount: 1 }),
      operation({ id: 3, operationType: "fee", quantity: 0, unitPrice: null, grossAmount: 3 }),
    ]);

    expect(positions[0]).toMatchObject({ costBasis: 102, dividends: 7, fees: 6 });
  });
});
