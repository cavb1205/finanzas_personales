import { describe, expect, it } from "vitest";
import { treasuryCollectionReportSchema } from "./schemas";

const report = {
  occurredOn: "2026-08-22",
  workerId: 1,
  routeId: 1,
  cashAmount: 10_000,
  transferAmount: 0,
  bankAccountId: null,
  notes: "",
};

describe("treasury collection dates", () => {
  it("accepts Monday through Saturday", () => {
    expect(treasuryCollectionReportSchema.safeParse(report).success).toBe(true);
  });

  it("rejects Sunday before reaching the database constraint", () => {
    const result = treasuryCollectionReportSchema.safeParse({ ...report, occurredOn: "2026-08-23" });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.some((issue) => issue.path[0] === "occurredOn")).toBe(true);
    }
  });
});
