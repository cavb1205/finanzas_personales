import { getDatabasePool } from "@/lib/db";
import type { CajaChileRecurringOccurrenceInput, CajaChileRecurringRuleInput } from "@/lib/schemas";
import { CAJA_CHILE_ACCOUNT_SLUG, getCajaChileCategories, type CajaChileCategory } from "./caja-chile-categories";

export type CajaChileRecurringRule = CajaChileRecurringRuleInput & {
  id: number;
  categoryName: string;
  categorySlug: string;
  nextOccurrence: string;
};

export type CajaChileRecurringOverview = {
  rules: CajaChileRecurringRule[];
  categories: CajaChileCategory[];
  occurrences: CajaChileRecurringOccurrence[];
  activeIncome: number;
  activeExpenses: number;
  activeBalance: number;
};

export type CajaChileRecurringOccurrence = {
  ruleId: number;
  occurrenceOn: string;
  status: "pending" | "paid";
  transactionId?: number;
  description: string;
  categoryName: string;
  movementKind: "income" | "expense";
  moneyScope: "personal" | "work" | "shared";
  amount: number;
};

type RuleRow = {
  id: string;
  category_id: string;
  category_name: string;
  category_slug: string;
  movement_kind: "income" | "expense";
  money_scope: "personal" | "work" | "shared";
  description: string;
  amount: string;
  day_of_month: number;
  is_active: boolean;
};

type OccurrenceRow = {
  recurring_rule_id: string;
  occurrence_on: string | Date;
  transaction_id: string | null;
};

function isCajaChilePostgresEnabled(): boolean {
  const provider = process.env.CASH_CHILE_DATA_SOURCE ?? process.env.FINANCE_DATA_SOURCE ?? "sheets";
  return provider === "postgres";
}

/** Fecha de hoy en Santiago como Date local (medianoche), sin depender de la zona del servidor (UTC en Vercel). */
export function santiagoToday(now = new Date()): Date {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const value = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((part) => part.type === type)?.value);
  return new Date(value("year"), value("month") - 1, value("day"));
}

export function nextOccurrence(dayOfMonth: number, today = santiagoToday()): string {
  const now = today;
  const candidate = new Date(now.getFullYear(), now.getMonth(), dayOfMonth);
  if (candidate < new Date(now.getFullYear(), now.getMonth(), now.getDate())) {
    candidate.setMonth(candidate.getMonth() + 1);
  }
  const year = candidate.getFullYear();
  const month = String(candidate.getMonth() + 1).padStart(2, "0");
  const day = String(candidate.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function toIsoDate(value: string | Date): string {
  return value instanceof Date ? value.toISOString().slice(0, 10) : value.slice(0, 10);
}

function todayIso(): string {
  const now = santiagoToday();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function addDays(date: Date, days: number): Date {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  copy.setDate(copy.getDate() + days);
  return copy;
}

export function buildOccurrences(rules: CajaChileRecurringRule[], completed: Map<string, number>, start: Date, end: Date): CajaChileRecurringOccurrence[] {
  const result: CajaChileRecurringOccurrence[] = [];
  for (const rule of rules) {
    if (!rule.isActive) continue;
    for (let cursor = new Date(start.getFullYear(), start.getMonth(), 1); cursor <= end; cursor = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1)) {
      const date = new Date(cursor.getFullYear(), cursor.getMonth(), rule.dayOfMonth);
      if (date < start || date > end) continue;
      const occurrenceOn = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
      const transactionId = completed.get(`${rule.id}:${occurrenceOn}`);
      result.push({
        ruleId: rule.id,
        occurrenceOn,
        status: transactionId ? "paid" : "pending",
        transactionId,
        description: rule.description,
        categoryName: rule.categoryName,
        movementKind: rule.movementKind,
        moneyScope: rule.moneyScope,
        amount: rule.amount,
      });
    }
  }
  return result.toSorted((left, right) => left.occurrenceOn.localeCompare(right.occurrenceOn) || left.description.localeCompare(right.description));
}

function rowToRule(row: RuleRow): CajaChileRecurringRule {
  return {
    id: Number(row.id),
    categoryId: Number(row.category_id),
    categoryName: row.category_name,
    categorySlug: row.category_slug,
    movementKind: row.movement_kind,
    moneyScope: row.money_scope,
    description: row.description,
    amount: Number(row.amount),
    dayOfMonth: row.day_of_month,
    isActive: row.is_active,
    nextOccurrence: nextOccurrence(row.day_of_month),
  };
}

async function getRules(): Promise<CajaChileRecurringRule[]> {
  const { rows } = await getDatabasePool().query<RuleRow>(
    `SELECT rule.id, rule.category_id, category.name AS category_name, category.slug AS category_slug,
            rule.movement_kind, rule.money_scope, rule.description, rule.amount::text,
            rule.day_of_month, rule.is_active
     FROM cash_recurring_rules AS rule
     INNER JOIN accounts AS account ON account.id = rule.account_id
     INNER JOIN cash_categories AS category ON category.id = rule.category_id
     WHERE account.slug = $1
     ORDER BY rule.is_active DESC, rule.day_of_month, rule.description`,
    [CAJA_CHILE_ACCOUNT_SLUG]
  );
  return rows.map(rowToRule);
}

export async function getCajaChileRecurringOverview(): Promise<CajaChileRecurringOverview | null> {
  if (!isCajaChilePostgresEnabled()) return null;
  const now = santiagoToday();
  const start = addDays(now, -7);
  const end = addDays(now, 30);
  const [rules, categories, occurrenceResult] = await Promise.all([
    getRules(),
    getCajaChileCategories(),
    getDatabasePool().query<OccurrenceRow>(
      `SELECT occurrence.recurring_rule_id, occurrence.occurrence_on, occurrence.transaction_id
       FROM cash_recurring_rule_occurrences AS occurrence
       INNER JOIN cash_recurring_rules AS rule ON rule.id = occurrence.recurring_rule_id
       INNER JOIN accounts AS account ON account.id = rule.account_id
       WHERE account.slug = $1 AND occurrence.occurrence_on BETWEEN $2 AND $3`,
      [CAJA_CHILE_ACCOUNT_SLUG, toIsoDate(start), toIsoDate(end)]
    ),
  ]);
  const completed = new Map(occurrenceResult.rows.map((row) => [`${row.recurring_rule_id}:${toIsoDate(row.occurrence_on)}`, Number(row.transaction_id ?? 0)]));
  const occurrences = buildOccurrences(rules, completed, start, end);
  const activeRules = rules.filter((rule) => rule.isActive);
  const activeIncome = activeRules.filter((rule) => rule.movementKind === "income").reduce((sum, rule) => sum + rule.amount, 0);
  const activeExpenses = activeRules.filter((rule) => rule.movementKind === "expense").reduce((sum, rule) => sum + rule.amount, 0);
  return { rules, categories, occurrences, activeIncome, activeExpenses, activeBalance: activeIncome - activeExpenses };
}

export async function completeCajaChileRecurringOccurrence(input: CajaChileRecurringOccurrenceInput): Promise<void> {
  if (!isCajaChilePostgresEnabled()) throw new Error("Las reglas recurrentes requieren PostgreSQL en Caja Chile");
  if (input.occurrenceOn > todayIso()) throw new Error("Solo puedes registrar movimientos cuya fecha ya llegó");
  const [, , day] = input.occurrenceOn.split("-").map(Number);
  const client = await getDatabasePool().connect();
  try {
    await client.query("BEGIN");
    const ruleResult = await client.query<RuleRow & { account_id: string }>(
      `SELECT rule.id, rule.account_id, rule.category_id, category.name AS category_name, category.slug AS category_slug,
              rule.movement_kind, rule.money_scope, rule.description, rule.amount::text, rule.day_of_month, rule.is_active
       FROM cash_recurring_rules AS rule
       INNER JOIN accounts AS account ON account.id = rule.account_id
       INNER JOIN cash_categories AS category ON category.id = rule.category_id
       WHERE rule.id = $1 AND account.slug = $2
       FOR UPDATE`,
      [input.ruleId, CAJA_CHILE_ACCOUNT_SLUG]
    );
    const rule = ruleResult.rows[0];
    if (!rule || !rule.is_active) throw new Error("La plantilla no está disponible");
    if (rule.day_of_month !== day) throw new Error("La fecha no corresponde al día configurado en la plantilla");

    const completed = await client.query(
      "SELECT id FROM cash_recurring_rule_occurrences WHERE recurring_rule_id = $1 AND occurrence_on = $2 FOR UPDATE",
      [input.ruleId, input.occurrenceOn]
    );
    if (completed.rows[0]) throw new Error("Este movimiento recurrente ya fue registrado");

    const transactionResult = await client.query<{ id: string }>(
      `INSERT INTO cash_transactions
        (account_id, occurred_on, flow_type, movement_kind, category, category_id, money_scope,
         description, is_recurring, needs_category_review, amount)
       VALUES ($1, $2, $3, $3, $4, $5, $6, $7, TRUE, FALSE, $8)
       RETURNING id`,
      [rule.account_id, input.occurrenceOn, rule.movement_kind, rule.category_name, rule.category_id, rule.money_scope, rule.description, rule.amount]
    );
    await client.query(
      `INSERT INTO cash_recurring_rule_occurrences (recurring_rule_id, occurrence_on, status, transaction_id)
       VALUES ($1, $2, 'paid', $3)`,
      [input.ruleId, input.occurrenceOn, transactionResult.rows[0].id]
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

async function assertCategory(categoryId: number, movementKind: CajaChileRecurringRuleInput["movementKind"]): Promise<void> {
  const result = await getDatabasePool().query(
    "SELECT id FROM cash_categories WHERE id = $1 AND country_code = 'CL' AND entry_kind = $2 AND is_active = TRUE",
    [categoryId, movementKind]
  );
  if (!result.rows[0]) throw new Error("La categoría no está disponible para este tipo de movimiento");
}

export async function createCajaChileRecurringRule(input: CajaChileRecurringRuleInput): Promise<void> {
  if (!isCajaChilePostgresEnabled()) throw new Error("Las reglas recurrentes requieren PostgreSQL en Caja Chile");
  await assertCategory(input.categoryId, input.movementKind);
  const result = await getDatabasePool().query(
    `INSERT INTO cash_recurring_rules
       (account_id, category_id, movement_kind, money_scope, description, amount, day_of_month, is_active)
     SELECT id, $2, $3, $4, $5, $6, $7, $8 FROM accounts WHERE slug = $1`,
    [CAJA_CHILE_ACCOUNT_SLUG, input.categoryId, input.movementKind, input.moneyScope, input.description, input.amount, input.dayOfMonth, input.isActive]
  );
  if (result.rowCount !== 1) throw new Error("No se encontró la cuenta Caja Chile");
}

export async function updateCajaChileRecurringRule(id: number, input: CajaChileRecurringRuleInput): Promise<void> {
  if (!isCajaChilePostgresEnabled()) throw new Error("Las reglas recurrentes requieren PostgreSQL en Caja Chile");
  await assertCategory(input.categoryId, input.movementKind);
  const result = await getDatabasePool().query(
    `UPDATE cash_recurring_rules
     SET category_id = $2, movement_kind = $3, money_scope = $4, description = $5,
         amount = $6, day_of_month = $7, is_active = $8, updated_at = NOW()
     WHERE id = $1 AND account_id = (SELECT id FROM accounts WHERE slug = $9)`,
    [id, input.categoryId, input.movementKind, input.moneyScope, input.description, input.amount, input.dayOfMonth, input.isActive, CAJA_CHILE_ACCOUNT_SLUG]
  );
  if (result.rowCount !== 1) throw new Error("La regla recurrente no existe");
}

export async function deleteCajaChileRecurringRule(id: number): Promise<void> {
  if (!isCajaChilePostgresEnabled()) throw new Error("Las reglas recurrentes requieren PostgreSQL en Caja Chile");
  const result = await getDatabasePool().query(
    "DELETE FROM cash_recurring_rules WHERE id = $1 AND account_id = (SELECT id FROM accounts WHERE slug = $2)",
    [id, CAJA_CHILE_ACCOUNT_SLUG]
  );
  if (result.rowCount !== 1) throw new Error("La regla recurrente no existe");
}
