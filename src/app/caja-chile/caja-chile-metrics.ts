import type { CashTransaction } from "@/lib/finance/types";

export type MoneyScope = "personal" | "work" | "shared";

export type CategoryBreakdown = {
  name: string;
  amount: number;
  count: number;
  share: number;
};

export type ScopeBreakdown = {
  scope: MoneyScope;
  amount: number;
  share: number;
};

export type CajaChileMonthlySnapshot = {
  period: { key: string; label: string; isCurrentMonth: boolean; daysElapsed: number; daysInMonth: number };
  ingresos: number;
  gastos: number;
  saldo: number;
  ahorroRate: number | null;
  gastoDiario: number;
  gastoVsPeriodoAnterior: number | null;
  categories: CategoryBreakdown[];
  scopes: ScopeBreakdown[];
  recentTransactions: CashTransaction[];
};

export type CajaChileShortTermSnapshot = {
  today: {
    key: string;
    label: string;
    ingresos: number;
    gastos: number;
    saldo: number;
    movementCount: number;
    largestExpense: { description: string; category: string; amount: number } | null;
  };
  week: {
    startKey: string;
    endKey: string;
    label: string;
    ingresos: number;
    gastos: number;
    saldo: number;
    movementCount: number;
    gastoVsPreviousComparable: number | null;
    primaryCategory: string | null;
  };
  budgetPacing: {
    totalLimit: number;
    totalSpent: number;
    expectedSpent: number;
    differenceAgainstPace: number;
    daysElapsed: number;
    daysInMonth: number;
  } | null;
};

type ChileDateParts = { year: number; month: number; day: number };

function monthKeyFromDate(fecha: string): string | null {
  const match = fecha.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (match) return `${match[1]}-${match[2].padStart(2, "0")}`;

  const parts = fecha.split(/[/-]/);
  if (parts.length !== 3) return null;
  const [day, month, year] = parts;
  if (!day || !month || !year || year.length !== 4) return null;
  return `${year}-${month.padStart(2, "0")}`;
}

function dateKeyFromDate(fecha: string): string | null {
  const isoMatch = fecha.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (isoMatch) return `${isoMatch[1]}-${isoMatch[2].padStart(2, "0")}-${isoMatch[3].padStart(2, "0")}`;

  const parts = fecha.split(/[/-]/);
  if (parts.length !== 3) return null;
  const [day, month, year] = parts;
  if (!day || !month || !year || year.length !== 4) return null;
  return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
}

function chileDateParts(now: Date): ChileDateParts {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Santiago",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const value = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((part) => part.type === type)?.value);
  return { year: value("year"), month: value("month"), day: value("day") };
}

function chileDateKey(now: Date): string {
  const { year, month, day } = chileDateParts(now);
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function dateKeyFromParts(parts: ChileDateParts): string {
  return `${parts.year}-${String(parts.month).padStart(2, "0")}-${String(parts.day).padStart(2, "0")}`;
}

function dateFromKey(dateKey: string): Date {
  const [year, month, day] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

function addDays(dateKey: string, days: number): string {
  const date = dateFromKey(dateKey);
  date.setUTCDate(date.getUTCDate() + days);
  return dateKeyFromParts({ year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() });
}

function weekStart(dateKey: string): string {
  const dayOfWeek = dateFromKey(dateKey).getUTCDay();
  return addDays(dateKey, -((dayOfWeek + 6) % 7));
}

function shortDateLabel(dateKey: string): string {
  const [year, month, day] = dateKey.split("-").map(Number);
  return new Intl.DateTimeFormat("es-CL", { day: "numeric", month: "short" })
    .format(new Date(Date.UTC(year, month - 1, day)))
    .replace(".", "");
}

function aggregateRange(transactions: CashTransaction[], startKey: string, endKey: string) {
  const entries = transactions.filter((transaction) => {
    const key = dateKeyFromDate(transaction.fecha);
    return key !== null && key >= startKey && key <= endKey;
  });
  return {
    entries,
    ingresos: entries.reduce((total, transaction) => total + transaction.ingreso, 0),
    gastos: entries.reduce((total, transaction) => total + transaction.gasto, 0),
  };
}

function primaryExpenseCategory(transactions: CashTransaction[]): string | null {
  const categories = new Map<string, number>();
  for (const transaction of transactions) {
    if (transaction.gasto <= 0) continue;
    const category = transaction.categoria.trim() || "Sin categoría";
    categories.set(category, (categories.get(category) ?? 0) + transaction.gasto);
  }
  let primary: string | null = null;
  let highest = 0;
  for (const [category, amount] of categories) {
    if (amount > highest) {
      primary = category;
      highest = amount;
    }
  }
  return primary;
}

function daySortKey(fecha: string): number {
  const isoMatch = fecha.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (isoMatch) return Number(`${isoMatch[1]}${isoMatch[2].padStart(2, "0")}${isoMatch[3].padStart(2, "0")}`);

  const parts = fecha.split(/[/-]/);
  if (parts.length !== 3) return 0;
  const [day, month, year] = parts;
  return Number(`${year}${month.padStart(2, "0")}${day.padStart(2, "0")}`);
}

function monthLabel(monthKey: string): string {
  const [year, month] = monthKey.split("-");
  return new Intl.DateTimeFormat("es-CL", { month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(Date.UTC(Number(year), Number(month) - 1, 1))
  );
}

function daysInMonth(monthKey: string): number {
  const [year, month] = monthKey.split("-");
  return new Date(Number(year), Number(month), 0).getDate();
}

function scopeOf(transaction: CashTransaction): MoneyScope {
  return transaction.moneyScope ?? "personal";
}

export function buildCajaChileMonthlySnapshot(
  transactions: CashTransaction[],
  now = new Date()
): CajaChileMonthlySnapshot | null {
  const transactionMonths = transactions
    .map((transaction) => monthKeyFromDate(transaction.fecha))
    .filter((month): month is string => Boolean(month));
  if (transactionMonths.length === 0) return null;

  const chileNow = chileDateParts(now);
  const nowKey = `${chileNow.year}-${String(chileNow.month).padStart(2, "0")}`;
  const distinctMonths = Array.from(new Set(transactionMonths)).toSorted();
  const periodKey = distinctMonths.includes(nowKey) ? nowKey : distinctMonths.at(-1)!;
  const previousPeriodKey = distinctMonths.filter((month) => month < periodKey).at(-1);
  const periodTransactions = transactions.filter((transaction) => monthKeyFromDate(transaction.fecha) === periodKey);
  const previousExpenses = previousPeriodKey
    ? transactions
        .filter((transaction) => monthKeyFromDate(transaction.fecha) === previousPeriodKey)
        .reduce((total, transaction) => total + transaction.gasto, 0)
    : 0;

  const ingresos = periodTransactions.reduce((total, transaction) => total + transaction.ingreso, 0);
  const gastos = periodTransactions.reduce((total, transaction) => total + transaction.gasto, 0);
  const isCurrentMonth = periodKey === nowKey;
  const totalDays = daysInMonth(periodKey);
  const elapsedDays = isCurrentMonth ? Math.min(Math.max(chileNow.day, 1), totalDays) : totalDays;
  const categoryMap = new Map<string, { amount: number; count: number }>();
  const scopeMap = new Map<MoneyScope, number>([
    ["personal", 0],
    ["work", 0],
    ["shared", 0],
  ]);

  for (const transaction of periodTransactions) {
    if (transaction.gasto <= 0) continue;
    const category = transaction.categoria.trim() || "Sin categoría";
    const categoryTotal = categoryMap.get(category) ?? { amount: 0, count: 0 };
    categoryMap.set(category, {
      amount: categoryTotal.amount + transaction.gasto,
      count: categoryTotal.count + 1,
    });
    const scope = scopeOf(transaction);
    scopeMap.set(scope, (scopeMap.get(scope) ?? 0) + transaction.gasto);
  }

  const categories = Array.from(categoryMap.entries())
    .map(([name, value]) => ({
      name,
      amount: value.amount,
      count: value.count,
      share: gastos > 0 ? value.amount / gastos : 0,
    }))
    .toSorted((left, right) => right.amount - left.amount);
  const scopes = (["personal", "work", "shared"] as const).map((scope) => {
    const amount = scopeMap.get(scope) ?? 0;
    return { scope, amount, share: gastos > 0 ? amount / gastos : 0 };
  });
  return {
    period: {
      key: periodKey,
      label: monthLabel(periodKey),
      isCurrentMonth,
      daysElapsed: elapsedDays,
      daysInMonth: totalDays,
    },
    ingresos,
    gastos,
    saldo: ingresos - gastos,
    ahorroRate: ingresos > 0 ? (ingresos - gastos) / ingresos : null,
    gastoDiario: elapsedDays > 0 ? gastos / elapsedDays : 0,
    gastoVsPeriodoAnterior: previousExpenses > 0 ? (gastos - previousExpenses) / previousExpenses : null,
    categories,
    scopes,
    recentTransactions: transactions.toSorted((left, right) => daySortKey(right.fecha) - daySortKey(left.fecha)).slice(0, 5),
  };
}

export function buildCajaChileShortTermSnapshot(
  transactions: CashTransaction[],
  budget: { configuredCount: number; totalLimit: number; totalSpent: number } | null,
  now = new Date()
): CajaChileShortTermSnapshot {
  const todayKey = chileDateKey(now);
  const currentWeekStart = weekStart(todayKey);
  const today = aggregateRange(transactions, todayKey, todayKey);
  const currentWeek = aggregateRange(transactions, currentWeekStart, todayKey);
  const previousComparable = aggregateRange(transactions, addDays(currentWeekStart, -7), addDays(todayKey, -7));
  const chileNow = chileDateParts(now);
  const largestExpense = today.entries
    .filter((transaction) => transaction.gasto > 0)
    .toSorted((left, right) => right.gasto - left.gasto)[0];
  const daysInCurrentMonth = daysInMonth(`${chileNow.year}-${String(chileNow.month).padStart(2, "0")}`);
  const budgetPacing = budget && budget.configuredCount > 0 && budget.totalLimit > 0
    ? {
        totalLimit: budget.totalLimit,
        totalSpent: budget.totalSpent,
        expectedSpent: Math.round((budget.totalLimit * chileNow.day) / daysInCurrentMonth),
        differenceAgainstPace: budget.totalSpent - Math.round((budget.totalLimit * chileNow.day) / daysInCurrentMonth),
        daysElapsed: chileNow.day,
        daysInMonth: daysInCurrentMonth,
      }
    : null;

  return {
    today: {
      key: todayKey,
      label: shortDateLabel(todayKey),
      ingresos: today.ingresos,
      gastos: today.gastos,
      saldo: today.ingresos - today.gastos,
      movementCount: today.entries.length,
      largestExpense: largestExpense
        ? {
            description: largestExpense.descripcion || "Sin descripción",
            category: largestExpense.categoria.trim() || "Sin categoría",
            amount: largestExpense.gasto,
          }
        : null,
    },
    week: {
      startKey: currentWeekStart,
      endKey: todayKey,
      label: `${shortDateLabel(currentWeekStart)} a ${shortDateLabel(todayKey)}`,
      ingresos: currentWeek.ingresos,
      gastos: currentWeek.gastos,
      saldo: currentWeek.ingresos - currentWeek.gastos,
      movementCount: currentWeek.entries.length,
      gastoVsPreviousComparable: previousComparable.gastos > 0
        ? (currentWeek.gastos - previousComparable.gastos) / previousComparable.gastos
        : null,
      primaryCategory: primaryExpenseCategory(currentWeek.entries),
    },
    budgetPacing,
  };
}
