import { getDatabasePool } from "@/lib/db";
import type { CajaChileCategoryReviewInput } from "@/lib/schemas";

export type CajaChileReviewGroup = {
  descriptionKey: string;
  description: string;
  movementKind: "income" | "expense";
  movementCount: number;
  total: number;
};

export type CajaChileCategory = {
  id: number;
  slug: string;
  name: string;
  entryKind: "income" | "expense";
  groupName: string;
  moneyScope: "personal" | "work" | "shared";
};

type ReviewGroupRow = {
  description_key: string;
  description: string;
  movement_kind: "income" | "expense";
  movement_count: string;
  total: string;
};

type CategoryRow = {
  id: string;
  slug: string;
  name: string;
  entry_kind: "income" | "expense";
  group_name: string;
  money_scope: "personal" | "work" | "shared";
};

const CHILE_ACCOUNT_SLUG = "caja-chile";

export async function getCajaChileReviewData(): Promise<{
  groups: CajaChileReviewGroup[];
  categories: CajaChileCategory[];
}> {
  const database = getDatabasePool();
  const [groupsResult, categoriesResult] = await Promise.all([
    database.query<ReviewGroupRow>(
      `SELECT
         lower(btrim(transaction.description)) AS description_key,
         MIN(transaction.description) AS description,
         transaction.flow_type AS movement_kind,
         COUNT(*)::text AS movement_count,
         SUM(transaction.amount)::text AS total
       FROM cash_transactions AS transaction
       INNER JOIN accounts ON accounts.id = transaction.account_id
       WHERE accounts.slug = $1
         AND transaction.needs_category_review = TRUE
       GROUP BY lower(btrim(transaction.description)), transaction.flow_type
       ORDER BY SUM(transaction.amount) DESC, movement_count DESC`,
      [CHILE_ACCOUNT_SLUG]
    ),
    database.query<CategoryRow>(
      `SELECT id, slug, name, entry_kind, group_name, money_scope
       FROM cash_categories
       WHERE country_code = 'CL' AND is_active = TRUE
       ORDER BY entry_kind, sort_order, name`
    ),
  ]);

  return {
    groups: groupsResult.rows.map((row) => ({
      descriptionKey: row.description_key,
      description: row.description || "Sin descripción",
      movementKind: row.movement_kind,
      movementCount: Number(row.movement_count),
      total: Number(row.total),
    })),
    categories: categoriesResult.rows.map((row) => ({
      id: Number(row.id),
      slug: row.slug,
      name: row.name,
      entryKind: row.entry_kind,
      groupName: row.group_name,
      moneyScope: row.money_scope,
    })),
  };
}

export async function applyCajaChileCategoryReview(
  input: CajaChileCategoryReviewInput
): Promise<{ updated: number; categoryName: string }> {
  const database = getDatabasePool();
  const client = await database.connect();

  try {
    await client.query("BEGIN");
    const categoryResult = await client.query<CategoryRow>(
      `SELECT id, slug, name, entry_kind, group_name, money_scope
       FROM cash_categories
       WHERE country_code = 'CL'
         AND slug = $1
         AND entry_kind = $2
         AND is_active = TRUE
       FOR UPDATE`,
      [input.categorySlug, input.movementKind]
    );
    const category = categoryResult.rows[0];
    if (!category) throw new Error("La categoría no corresponde al tipo de movimiento");

    const updateResult = await client.query(
      `UPDATE cash_transactions AS transaction
       SET category_id = $1,
           category = $2,
           money_scope = $3,
           movement_kind = $4,
           needs_category_review = FALSE,
           updated_at = NOW()
       WHERE transaction.account_id = (
         SELECT id FROM accounts WHERE slug = $5
       )
         AND lower(btrim(transaction.description)) = $6
         AND transaction.flow_type = $4
         AND transaction.needs_category_review = TRUE`,
      [
        category.id,
        category.name,
        input.moneyScope,
        input.movementKind,
        CHILE_ACCOUNT_SLUG,
        input.descriptionKey,
      ]
    );
    await client.query("COMMIT");
    return { updated: updateResult.rowCount ?? 0, categoryName: category.name };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
