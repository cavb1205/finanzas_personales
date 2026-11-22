import { describe, expect, it } from "vitest";
import {
  calculateTreasurySalary,
  currentChileIsoDate,
  currentPayrollWeekStart,
  payrollWeekStartForDate,
  payrollWeekDays,
} from "./treasury-payroll-calculations";

describe("treasury payroll calculations", () => {
  it("uses the Chilean calendar for the daily close date", () => {
    expect(currentChileIsoDate(new Date("2026-07-23T02:30:00.000Z"))).toBe("2026-07-22");
  });

  it("uses the Chilean calendar instead of the server time zone", () => {
    // It is Sunday night in Chile, although UTC has already moved to Monday.
    expect(currentPayrollWeekStart(new Date("2026-07-20T02:30:00.000Z"))).toBe("2026-07-13");
    expect(currentPayrollWeekStart(new Date("2026-07-20T15:00:00.000Z"))).toBe("2026-07-20");
  });

  it("generates the six collection days from Monday through Saturday", () => {
    expect(payrollWeekDays("2026-07-20")).toEqual([
      "2026-07-20",
      "2026-07-21",
      "2026-07-22",
      "2026-07-23",
      "2026-07-24",
      "2026-07-25",
    ]);
  });

  it("assigns a report to the Monday of its Chilean payroll week", () => {
    expect(payrollWeekStartForDate("2026-07-25")).toBe("2026-07-20");
  });

  it("rounds a weekly salary in whole Chilean pesos", () => {
    expect(calculateTreasurySalary(1_844_500, 3)).toBe(55_335);
    expect(calculateTreasurySalary(999, 2.5)).toBe(25);
  });
});
