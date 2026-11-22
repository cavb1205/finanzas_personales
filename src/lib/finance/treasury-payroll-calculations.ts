/**
 * Payroll uses the Chilean calendar even when the server runs in another time zone.
 * Date-only values are constructed in UTC to avoid daylight-saving shifts.
 */
function isoFromUtcDate(value: Date): string {
  return value.toISOString().slice(0, 10);
}

function chileanCalendarDate(now: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Santiago",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const values = Object.fromEntries(
    parts
      .filter((part) => part.type !== "literal")
      .map((part) => [part.type, Number(part.value)])
  );

  return { year: values.year, month: values.month, day: values.day };
}

export function currentChileIsoDate(now = new Date()): string {
  const { year, month, day } = chileanCalendarDate(now);
  return isoFromUtcDate(new Date(Date.UTC(year, month - 1, day)));
}

export function currentPayrollWeekStart(now = new Date()): string {
  const { year, month, day: date } = chileanCalendarDate(now);
  const local = new Date(Date.UTC(year, month - 1, date));
  const day = local.getUTCDay();
  const offset = day === 0 ? -6 : 1 - day;
  local.setUTCDate(local.getUTCDate() + offset);
  return isoFromUtcDate(local);
}

/** Calculates the Monday of an ISO calendar date without depending on server time zone. */
export function payrollWeekStartForDate(isoDate: string): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  const weekday = date.getUTCDay();
  const offset = weekday === 0 ? -6 : 1 - weekday;
  date.setUTCDate(date.getUTCDate() + offset);
  return isoFromUtcDate(date);
}

export function payrollWeekDays(weekStart: string): string[] {
  const [year, month, day] = weekStart.split("-").map(Number);
  return Array.from({ length: 6 }, (_, index) =>
    isoFromUtcDate(new Date(Date.UTC(year, month - 1, day + index)))
  );
}

/** CLP are recorded as whole pesos, so payroll is rounded once at the final amount. */
export function calculateTreasurySalary(totalCollected: number, commissionRate: number): number {
  return Math.round(totalCollected * commissionRate / 100);
}
