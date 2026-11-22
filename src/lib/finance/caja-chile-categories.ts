import { getDatabasePool } from "@/lib/db";

const CHILE_ACCOUNT_SLUG = "caja-chile";

export type CajaChileCategory = {
  id: number;
  slug: string;
  name: string;
  entryKind: "income" | "expense";
  groupName: string;
  moneyScope: "personal" | "work" | "shared";
  sortOrder: number;
  isActive: boolean;
  movementCount: number;
};

export type CajaChileCategoryInput = Omit<CajaChileCategory, "id" | "movementCount" | "sortOrder"> & {
  sortOrder?: number;
};

type CategoryRow = {
  id: string;
  slug: string;
  name: string;
  entry_kind: "income" | "expense";
  group_name: string;
  money_scope: "personal" | "work" | "shared";
  sort_order: number;
  is_active: boolean;
  movement_count: string;
};

function isCajaChilePostgresEnabled(): boolean {
  const provider = process.env.CASH_CHILE_DATA_SOURCE ?? process.env.FINANCE_DATA_SOURCE ?? "sheets";
  return provider === "postgres";
}

function rowToCategory(row: CategoryRow): CajaChileCategory {
  return {
    id: Number(row.id),
    slug: row.slug,
    name: row.name,
    entryKind: row.entry_kind,
    groupName: row.group_name,
    moneyScope: row.money_scope,
    sortOrder: row.sort_order,
    isActive: row.is_active,
    movementCount: Number(row.movement_count),
  };
}

export async function getCajaChileCategories(includeInactive = false): Promise<CajaChileCategory[]> {
  if (!isCajaChilePostgresEnabled()) return [];

  const { rows } = await getDatabasePool().query<CategoryRow>(
    `SELECT category.id, category.slug, category.name, category.entry_kind,
            category.group_name, category.money_scope, category.sort_order, category.is_active,
            COUNT(transaction.id)::text AS movement_count
     FROM cash_categories AS category
     LEFT JOIN cash_transactions AS transaction ON transaction.category_id = category.id
     WHERE category.country_code = 'CL'
       AND ($1::boolean = TRUE OR category.is_active = TRUE)
     GROUP BY category.id
     ORDER BY category.entry_kind, category.sort_order, category.name`,
    [includeInactive]
  );
  return rows.map(rowToCategory);
}

export async function createCajaChileCategory(input: CajaChileCategoryInput): Promise<CajaChileCategory> {
  if (!isCajaChilePostgresEnabled()) throw new Error("Las categorías requieren PostgreSQL en Caja Chile");

  const { rows } = await getDatabasePool().query<CategoryRow>(
    `INSERT INTO cash_categories
       (country_code, slug, name, entry_kind, group_name, money_scope, sort_order, is_active)
     VALUES ('CL', $1, $2, $3, $4, $5,
       COALESCE($6, (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM cash_categories WHERE country_code = 'CL')),
       $7)
     RETURNING id, slug, name, entry_kind, group_name, money_scope, sort_order, is_active, '0'::text AS movement_count`,
    [input.slug, input.name, input.entryKind, input.groupName, input.moneyScope, input.sortOrder ?? null, input.isActive]
  );
  return rowToCategory(rows[0]);
}

export async function updateCajaChileCategory(id: number, input: CajaChileCategoryInput): Promise<CajaChileCategory> {
  if (!isCajaChilePostgresEnabled()) throw new Error("Las categorías requieren PostgreSQL en Caja Chile");

  const { rows } = await getDatabasePool().query<CategoryRow>(
    `UPDATE cash_categories
     SET slug = $2, name = $3, entry_kind = $4, group_name = $5, money_scope = $6,
         sort_order = COALESCE($7, sort_order), is_active = $8
     WHERE id = $1 AND country_code = 'CL'
     RETURNING id, slug, name, entry_kind, group_name, money_scope, sort_order, is_active,
       (SELECT COUNT(*)::text FROM cash_transactions WHERE category_id = cash_categories.id) AS movement_count`,
    [id, input.slug, input.name, input.entryKind, input.groupName, input.moneyScope, input.sortOrder ?? null, input.isActive]
  );
  if (!rows[0]) throw new Error("La categoría no existe");
  return rowToCategory(rows[0]);
}

export async function setCajaChileCategoryActive(id: number, isActive: boolean): Promise<void> {
  if (!isCajaChilePostgresEnabled()) throw new Error("Las categorías requieren PostgreSQL en Caja Chile");
  const result = await getDatabasePool().query(
    "UPDATE cash_categories SET is_active = $2 WHERE id = $1 AND country_code = 'CL'",
    [id, isActive]
  );
  if (result.rowCount !== 1) throw new Error("La categoría no existe");
}

export const CAJA_CHILE_ACCOUNT_SLUG = CHILE_ACCOUNT_SLUG;
