import { getDatabasePool } from "@/lib/db";

const COLOMBIA_COUNTRY_CODE = "CO";

export type CajaColombiaCategory = {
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

export type CajaColombiaCategoryInput = Omit<CajaColombiaCategory, "id" | "movementCount" | "sortOrder"> & {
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

function isCajaColombiaPostgresEnabled(): boolean {
  const provider = process.env.CASH_COLOMBIA_DATA_SOURCE ?? process.env.FINANCE_DATA_SOURCE ?? "sheets";
  return provider === "postgres";
}

function rowToCategory(row: CategoryRow): CajaColombiaCategory {
  return {
    id: Number(row.id),
    slug: row.slug,
    name: row.name,
    entryKind: row.entry_kind,
    groupName: row.group_name,
    moneyScope: row.money_scope,
    sortOrder: Number(row.sort_order),
    isActive: row.is_active,
    movementCount: Number(row.movement_count),
  };
}

const categorySelect = `
  SELECT category.id, category.slug, category.name, category.entry_kind,
         category.group_name, category.money_scope, category.sort_order, category.is_active,
         COUNT(transaction.id)::text AS movement_count
  FROM cash_categories AS category
  LEFT JOIN cash_transactions AS transaction ON transaction.category_id = category.id
  WHERE category.country_code = '${COLOMBIA_COUNTRY_CODE}'
`;

export async function getCajaColombiaCategories(includeInactive = false): Promise<CajaColombiaCategory[]> {
  if (!isCajaColombiaPostgresEnabled()) return [];
  const { rows } = await getDatabasePool().query<CategoryRow>(
    `${categorySelect}
       AND ($1::boolean = TRUE OR category.is_active = TRUE)
     GROUP BY category.id
     ORDER BY category.entry_kind, category.sort_order, category.name`,
    [includeInactive]
  );
  return rows.map(rowToCategory);
}

export async function getCajaColombiaCategoryBySlug(slug: string): Promise<CajaColombiaCategory | null> {
  if (!isCajaColombiaPostgresEnabled()) return null;
  const { rows } = await getDatabasePool().query<CategoryRow>(
    `${categorySelect}
       AND category.slug = $1 AND category.is_active = TRUE
     GROUP BY category.id
     LIMIT 1`,
    [slug]
  );
  return rows[0] ? rowToCategory(rows[0]) : null;
}

export async function createCajaColombiaCategory(input: CajaColombiaCategoryInput): Promise<CajaColombiaCategory> {
  if (!isCajaColombiaPostgresEnabled()) throw new Error("Las categorías requieren PostgreSQL en Caja Colombia");
  const { rows } = await getDatabasePool().query<CategoryRow>(
    `INSERT INTO cash_categories
       (country_code, slug, name, entry_kind, group_name, money_scope, sort_order, is_active)
     VALUES ('CO', $1, $2, $3, $4, $5,
       COALESCE($6, (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM cash_categories WHERE country_code = 'CO')),
       $7)
     RETURNING id, slug, name, entry_kind, group_name, money_scope, sort_order, is_active, '0'::text AS movement_count`,
    [input.slug, input.name, input.entryKind, input.groupName, input.moneyScope, input.sortOrder ?? null, input.isActive]
  );
  return rowToCategory(rows[0]);
}

export async function updateCajaColombiaCategory(id: number, input: CajaColombiaCategoryInput): Promise<CajaColombiaCategory> {
  if (!isCajaColombiaPostgresEnabled()) throw new Error("Las categorías requieren PostgreSQL en Caja Colombia");
  const current = await getDatabasePool().query<{ entry_kind: "income" | "expense"; movement_count: string }>(
    `SELECT category.entry_kind, COUNT(transaction.id)::text AS movement_count
     FROM cash_categories AS category
     LEFT JOIN cash_transactions AS transaction ON transaction.category_id = category.id
     WHERE category.id = $1 AND category.country_code = 'CO'
     GROUP BY category.id`,
    [id]
  );
  const currentRow = current.rows[0];
  if (!currentRow) throw new Error("La categoría no existe");
  if (Number(currentRow.movement_count) > 0 && currentRow.entry_kind !== input.entryKind) {
    throw new Error("No puedes cambiar el tipo de una categoría que ya tiene movimientos");
  }

  const { rows } = await getDatabasePool().query<CategoryRow>(
    `UPDATE cash_categories
     SET slug = $2, name = $3, entry_kind = $4, group_name = $5, money_scope = $6,
         sort_order = COALESCE($7, sort_order), is_active = $8, updated_at = NOW()
     WHERE id = $1 AND country_code = 'CO'
     RETURNING id, slug, name, entry_kind, group_name, money_scope, sort_order, is_active,
       (SELECT COUNT(*)::text FROM cash_transactions WHERE category_id = cash_categories.id) AS movement_count`,
    [id, input.slug, input.name, input.entryKind, input.groupName, input.moneyScope, input.sortOrder ?? null, input.isActive]
  );
  if (!rows[0]) throw new Error("La categoría no existe");
  return rowToCategory(rows[0]);
}

export async function setCajaColombiaCategoryActive(id: number, isActive: boolean): Promise<void> {
  if (!isCajaColombiaPostgresEnabled()) throw new Error("Las categorías requieren PostgreSQL en Caja Colombia");
  const result = await getDatabasePool().query(
    "UPDATE cash_categories SET is_active = $2, updated_at = NOW() WHERE id = $1 AND country_code = 'CO'",
    [id, isActive]
  );
  if (result.rowCount !== 1) throw new Error("La categoría no existe");
}

