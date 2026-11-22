import { describe, expect, it } from "vitest";
import { portfolioOperationMutationSchema, portfolioOperationUpdateSchema } from "./schemas";

const purchase = { brokerId: 1, assetId: 1, occurredOn: "2026-09-21",
  operationType: "buy", quantity: 0.003028, unitPrice: 85168,
  grossAmount: 257.888704, feeAmount: 0, notes: "" };

describe("portfolio input precision", () => {
  it("preserves BTC values on creation and editing", () => {
    for (const result of [portfolioOperationMutationSchema.parse(purchase),
      portfolioOperationUpdateSchema.parse({ ...purchase, id: 1, version: 1 })]) {
      expect(result.quantity).toBe(0.003028);
      expect(result.unitPrice).toBe(85168);
      expect(result.grossAmount).toBe(257.888704);
    }
  });
  it("rejects formatted thousands rather than silently changing price", () => {
    expect(portfolioOperationMutationSchema.safeParse({ ...purchase, unitPrice: "85,168" }).success).toBe(false);
  });
  it("preserves fractional fees and validates unitless operations", () => {
    expect(portfolioOperationMutationSchema.parse({ ...purchase, feeAmount: 0.000123 }).feeAmount).toBe(0.000123);
    expect(portfolioOperationMutationSchema.safeParse({ ...purchase, operationType: "fee", quantity: 0, unitPrice: null }).success).toBe(true);
  });
});
