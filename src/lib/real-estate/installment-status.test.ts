import { describe, expect, it } from "vitest";
import { installmentStatus } from "./installment-status";

const base = { scheduledAmount: 3_000_000, paidAmount: 0, isCancelled: false, today: "2026-11-22" };

describe("installmentStatus", () => {
  it("marca vencida una cuota sin pagos cuya fecha ya pasó", () => {
    expect(installmentStatus({ ...base, dueOn: "2026-11-15" })).toBe("overdue");
  });

  it("marca vencida una cuota con abono parcial cuya fecha ya pasó", () => {
    expect(installmentStatus({ ...base, paidAmount: 2_500_000, dueOn: "2026-10-15" })).toBe("overdue");
  });

  it("mantiene pendiente o parcial las cuotas que aún no vencen", () => {
    expect(installmentStatus({ ...base, dueOn: "2026-12-15" })).toBe("pending");
    expect(installmentStatus({ ...base, paidAmount: 1_000_000, dueOn: "2026-12-15" })).toBe("partial");
  });

  it("no considera vencida una cuota que vence hoy", () => {
    expect(installmentStatus({ ...base, dueOn: "2026-11-22" })).toBe("pending");
  });

  it("respeta pagadas y canceladas aunque estén en el pasado", () => {
    expect(installmentStatus({ ...base, paidAmount: 3_000_000, dueOn: "2026-08-15" })).toBe("paid");
    expect(installmentStatus({ ...base, paidAmount: 3_500_000, dueOn: "2026-08-15" })).toBe("paid");
    expect(installmentStatus({ ...base, isCancelled: true, dueOn: "2026-08-15" })).toBe("cancelled");
  });
});
