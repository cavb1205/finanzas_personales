// Cálculos del inicio sin dependencias de servidor, para poder probarlos.

type Movement = { fecha: string; categoria: string; ingreso: number; gasto: number };

export type DateParts = { year: number; month: number; day: number };

export type MonthToDate = { income: number; expense: number; balance: number };

/** Acepta DD/MM/YYYY o YYYY-MM-DD. */
export function parseFecha(fecha: string): DateParts | null {
  const sep = fecha.includes("/") ? "/" : "-";
  const parts = fecha.slice(0, 10).split(sep).map(Number);
  if (parts.length !== 3 || parts.some((value) => !Number.isFinite(value))) return null;
  const [year, month, day] = sep === "/" ? [parts[2], parts[1], parts[0]] : parts;
  return { year, month, day };
}

export function previousMonth(year: number, month: number): { year: number; month: number } {
  return month === 1 ? { year: year - 1, month: 12 } : { year, month: month - 1 };
}

function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

/**
 * Suma ingresos y gastos de un mes hasta un día (inclusive). Si `upToDay` supera los
 * días del mes (p. ej. 31 contra febrero) se usa el último día del mes.
 */
export function monthToDate(
  movements: Movement[],
  year: number,
  month: number,
  upToDay: number,
  options: { excludeCategory?: string } = {}
): MonthToDate {
  const limit = Math.min(upToDay, daysInMonth(year, month));
  let income = 0;
  let expense = 0;
  for (const movement of movements) {
    const parts = parseFecha(movement.fecha);
    if (!parts || parts.year !== year || parts.month !== month || parts.day > limit) continue;
    if (options.excludeCategory && movement.categoria === options.excludeCategory) continue;
    income += movement.ingreso;
    expense += movement.gasto;
  }
  return { income, expense, balance: income - expense };
}

export function sumCategory(movements: Movement[], year: number, month: number, category: string): number {
  let total = 0;
  for (const movement of movements) {
    const parts = parseFecha(movement.fecha);
    if (parts && parts.year === year && parts.month === month && movement.categoria === category) total += movement.gasto;
  }
  return total;
}
