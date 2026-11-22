import { getDatabasePool } from "@/lib/db";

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
};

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

export async function getCajaChileBudgetOverview(): Promise<CajaChileBudgetOverview | null> {
  if (!isCajaChilePostgresEnabled()) return null;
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
  const alerts = configured
    .filter((category) => (category.usage ?? 0) >= 0.8)
    .toSorted((left, right) => (right.usage ?? 0) - (left.usage ?? 0));

  return {
    monthLabel: monthLabel(currentMonthStart),
    categories,
    configuredCount: configured.length,
    totalLimit,
    totalSpent,
    remaining: totalLimit - totalSpent,
    alerts,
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
