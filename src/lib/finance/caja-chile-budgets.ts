import { getDatabasePool } from "@/lib/db";
import type { MoneyScope } from "@/app/caja-chile/caja-chile-metrics";

const CHILE_ACCOUNT_SLUG = "caja-chile";

export type CajaChileBudgetCategory = {
  categoryId: number;
  slug: string;
  name: string;
  groupName: string;
  monthlyLimit: number | null;
  spent: number;
  remaining: number | null;
  usage: number | null;
};

export type CajaChileBudgetOverview = {
  monthLabel: string;
  categories: CajaChileBudgetCategory[];
  configuredCount: number;
  totalLimit: number;
  totalSpent: number;
  remaining: number;
  alerts: CajaChileBudgetCategory[];
  /** Fracción del límite desde la que se avisa (0.8 = 80 %). */
  alertThreshold: number;
  /** Si es false, `alerts` va vacío y las pantallas no resaltan categorías por uso. */
  alertsEnabled: boolean;
};

export type BudgetAlertOptions = { threshold?: number; enabled?: boolean };

type BudgetCategoryRow = {
  category_id: string;
  slug: string;
  name: string;
  group_name: string;
  monthly_limit: string | null;
  spent: string;
};

function isCajaChilePostgresEnabled(): boolean {
  const provider = process.env.CASH_CHILE_DATA_SOURCE ?? process.env.FINANCE_DATA_SOURCE ?? "sheets";
  return provider === "postgres";
}

function chileMonthStart(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Santiago",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(now);
  const value = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value;
  return `${value("year")}-${value("month")}-01`;
}

function monthLabel(monthStart: string): string {
  const [year, month] = monthStart.split("-").map(Number);
  return new Intl.DateTimeFormat("es-CL", { month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(Date.UTC(year, month - 1, 1))
  );
}

export async function getCajaChileBudgetOverview(options: BudgetAlertOptions = {}): Promise<CajaChileBudgetOverview | null> {
  if (!isCajaChilePostgresEnabled()) return null;
  const alertThreshold = options.threshold ?? 0.8;
  const alertsEnabled = options.enabled ?? true;
  const currentMonthStart = chileMonthStart();

  const { rows } = await getDatabasePool().query<BudgetCategoryRow>(
    `WITH chile_account AS (
       SELECT id FROM accounts WHERE slug = $1
     ),
     month_spending AS (
       SELECT transaction.category_id, SUM(transaction.amount)::text AS spent
       FROM cash_transactions AS transaction
       INNER JOIN chile_account ON chile_account.id = transaction.account_id
       WHERE transaction.flow_type = 'expense'
         AND transaction.occurred_on >= $2::date
         AND transaction.occurred_on < ($2::date + INTERVAL '1 month')::date
         AND transaction.category_id IS NOT NULL
       GROUP BY transaction.category_id
     )
     SELECT category.id AS category_id,
            category.slug,
            category.name,
            category.group_name,
            budget.monthly_limit::text AS monthly_limit,
            COALESCE(month_spending.spent, '0') AS spent
     FROM cash_categories AS category
     CROSS JOIN chile_account
     LEFT JOIN cash_category_budgets AS budget
       ON budget.account_id = chile_account.id AND budget.category_id = category.id
     LEFT JOIN month_spending ON month_spending.category_id = category.id
     WHERE category.country_code = 'CL'
       AND category.entry_kind = 'expense'
       AND category.is_active = TRUE
     ORDER BY category.sort_order, category.name`,
    [CHILE_ACCOUNT_SLUG, currentMonthStart]
  );

  const categories = rows.map((row) => {
    const monthlyLimit = row.monthly_limit === null ? null : Number(row.monthly_limit);
    const spent = Number(row.spent);
    return {
      categoryId: Number(row.category_id),
      slug: row.slug,
      name: row.name,
      groupName: row.group_name,
      monthlyLimit,
      spent,
      remaining: monthlyLimit === null ? null : monthlyLimit - spent,
      usage: monthlyLimit === null ? null : spent / monthlyLimit,
    };
  });
  const configured = categories.filter((category) => category.monthlyLimit !== null);
  const totalLimit = configured.reduce((total, category) => total + (category.monthlyLimit ?? 0), 0);
  const totalSpent = configured.reduce((total, category) => total + category.spent, 0);
  const alerts = (alertsEnabled ? configured : [])
    .filter((category) => (category.usage ?? 0) >= alertThreshold)
    .toSorted((left, right) => (right.usage ?? 0) - (left.usage ?? 0));

  return {
    monthLabel: monthLabel(currentMonthStart),
    categories,
    configuredCount: configured.length,
    totalLimit,
    totalSpent,
    remaining: totalLimit - totalSpent,
    alerts,
    alertThreshold,
    alertsEnabled,
  };
}

export async function saveCajaChileBudgets(
  budgets: Array<{ categoryId: number; monthlyLimit: number }>
): Promise<void> {
  if (!isCajaChilePostgresEnabled()) {
    throw new Error("Los presupuestos requieren que Caja Chile use PostgreSQL");
  }

  const database = getDatabasePool();
  const client = await database.connect();
  try {
    await client.query("BEGIN");
    const accountResult = await client.query<{ id: string }>(
      "SELECT id FROM accounts WHERE slug = $1 FOR UPDATE",
      [CHILE_ACCOUNT_SLUG]
    );
    const account = accountResult.rows[0];
    if (!account) throw new Error("No se encontró la cuenta Caja Chile");

    for (const budget of budgets) {
      const categoryResult = await client.query<{ id: string }>(
        `SELECT id FROM cash_categories
         WHERE id = $1 AND country_code = 'CL' AND entry_kind = 'expense' AND is_active = TRUE`,
        [budget.categoryId]
      );
      if (!categoryResult.rows[0]) throw new Error("Una categoría no es válida para Caja Chile");

      if (budget.monthlyLimit <= 0) {
        await client.query(
          "DELETE FROM cash_category_budgets WHERE account_id = $1 AND category_id = $2",
          [account.id, budget.categoryId]
        );
        continue;
      }

      await client.query(
        `INSERT INTO cash_category_budgets (account_id, category_id, monthly_limit)
         VALUES ($1, $2, $3)
         ON CONFLICT (account_id, category_id)
         DO UPDATE SET monthly_limit = EXCLUDED.monthly_limit, updated_at = NOW()`,
        [account.id, budget.categoryId, budget.monthlyLimit]
      );
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

// ---------------------------------------------------------------------------
// Vista por ámbito y comparación con meses cerrados.
// Los límites siguen siendo uno por categoría; aquí solo se reparte el gasto
// real entre personal / trabajo / compartido y se compara con meses anteriores.
// ---------------------------------------------------------------------------

const MONEY_SCOPES: MoneyScope[] = ["personal", "work", "shared"];
const CLOSED_MONTHS_COMPARED = 3;

export type BudgetScopeSpend = Record<MoneyScope, number>;

export type CajaChileBudgetHistoryCategory = {
  categoryId: number;
  spent: number;
  byScope: BudgetScopeSpend;
  /** Gasto del mes cerrado anterior; null si la cuenta aún no tenía movimientos. */
  previousMonth: number | null;
  /** Promedio de los últimos meses cerrados con historial; null si no hay ninguno. */
  average: number | null;
  /** Cantidad de meses cerrados usados para el promedio (0 a 3). */
  averageMonths: number;
};

export type CajaChileBudgetHistory = {
  previousMonthLabel: string;
  scopeTotals: BudgetScopeSpend;
  categories: CajaChileBudgetHistoryCategory[];
};

export type BudgetSpendRow = { month: string; money_scope: MoneyScope; category_id: string; spent: string };

function emptyScopes(): BudgetScopeSpend {
  return { personal: 0, work: 0, shared: 0 };
}

/** Desplaza un mes "YYYY-MM-01" y devuelve "YYYY-MM". */
export function shiftMonth(monthStart: string, delta: number): string {
  const [year, month] = monthStart.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1 + delta, 1)).toISOString().slice(0, 7);
}

export function buildBudgetHistory(input: {
  currentMonthStart: string;
  firstMonth: string | null;
  limits: Map<number, number>;
  rows: BudgetSpendRow[];
}): CajaChileBudgetHistory {
  const { currentMonthStart, firstMonth, limits, rows } = input;
  const currentMonth = currentMonthStart.slice(0, 7);
  const closedMonths = Array.from({ length: CLOSED_MONTHS_COMPARED }, (_, index) => shiftMonth(currentMonthStart, -(index + 1)));
  // Solo cuentan los meses desde el primer movimiento: un mes sin historial no es un mes sin gasto.
  const eligibleMonths = firstMonth === null ? [] : closedMonths.filter((month) => month >= firstMonth);
  const previousMonth = closedMonths[0];

  const spendByCategoryMonth = new Map<string, number>();
  const currentByScope = new Map<number, BudgetScopeSpend>();
  for (const row of rows) {
    const categoryId = Number(row.category_id);
    if (!limits.has(categoryId)) continue;
    const amount = Number(row.spent);
    const key = `${categoryId}:${row.month}`;
    spendByCategoryMonth.set(key, (spendByCategoryMonth.get(key) ?? 0) + amount);
    if (row.month === currentMonth) {
      const scopes = currentByScope.get(categoryId) ?? emptyScopes();
      scopes[row.money_scope] += amount;
      currentByScope.set(categoryId, scopes);
    }
  }

  const scopeTotals = emptyScopes();
  const categories = Array.from(limits.keys()).map((categoryId) => {
    const byScope = currentByScope.get(categoryId) ?? emptyScopes();
    for (const scope of MONEY_SCOPES) scopeTotals[scope] += byScope[scope];
    const monthSpend = (month: string) => spendByCategoryMonth.get(`${categoryId}:${month}`) ?? 0;
    const averageTotal = eligibleMonths.reduce((total, month) => total + monthSpend(month), 0);
    return {
      categoryId,
      spent: MONEY_SCOPES.reduce((total, scope) => total + byScope[scope], 0),
      byScope,
      previousMonth: eligibleMonths.includes(previousMonth) ? monthSpend(previousMonth) : null,
      average: eligibleMonths.length > 0 ? averageTotal / eligibleMonths.length : null,
      averageMonths: eligibleMonths.length,
    };
  });

  return { previousMonthLabel: monthLabel(`${previousMonth}-01`), scopeTotals, categories };
}

export async function getCajaChileBudgetHistory(): Promise<CajaChileBudgetHistory | null> {
  if (!isCajaChilePostgresEnabled()) return null;
  const currentMonthStart = chileMonthStart();
  const fromMonthStart = `${shiftMonth(currentMonthStart, -CLOSED_MONTHS_COMPARED)}-01`;
  const database = getDatabasePool();

  const [spend, budgets, first] = await Promise.all([
    database.query<BudgetSpendRow>(
      `SELECT to_char(transaction.occurred_on, 'YYYY-MM') AS month,
              transaction.money_scope,
              transaction.category_id::text AS category_id,
              SUM(transaction.amount)::text AS spent
       FROM cash_transactions AS transaction
       INNER JOIN accounts AS account ON account.id = transaction.account_id
       WHERE account.slug = $1
         AND transaction.flow_type = 'expense'
         AND transaction.category_id IS NOT NULL
         AND transaction.occurred_on >= $2::date
         AND transaction.occurred_on < ($3::date + INTERVAL '1 month')::date
       GROUP BY 1, 2, 3`,
      [CHILE_ACCOUNT_SLUG, fromMonthStart, currentMonthStart]
    ),
    database.query<{ category_id: string; monthly_limit: string }>(
      `SELECT budget.category_id::text AS category_id, budget.monthly_limit::text AS monthly_limit
       FROM cash_category_budgets AS budget
       INNER JOIN accounts AS account ON account.id = budget.account_id
       WHERE account.slug = $1`,
      [CHILE_ACCOUNT_SLUG]
    ),
    database.query<{ first_month: string | null }>(
      `SELECT to_char(MIN(transaction.occurred_on), 'YYYY-MM') AS first_month
       FROM cash_transactions AS transaction
       INNER JOIN accounts AS account ON account.id = transaction.account_id
       WHERE account.slug = $1`,
      [CHILE_ACCOUNT_SLUG]
    ),
  ]);

  return buildBudgetHistory({
    currentMonthStart,
    firstMonth: first.rows[0]?.first_month ?? null,
    limits: new Map(budgets.rows.map((row) => [Number(row.category_id), Number(row.monthly_limit)])),
    rows: spend.rows,
  });
}
