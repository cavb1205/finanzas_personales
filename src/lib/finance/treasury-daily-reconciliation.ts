import type { PoolClient } from "pg";
import { getDatabasePool } from "@/lib/db";
import type {
  TreasuryDailyReconciliationInput,
  TreasuryDailyReconciliationMutationInput,
} from "@/lib/schemas";
import { currentChileIsoDate } from "@/lib/finance/treasury-payroll-calculations";

type LocationType = "bank_account" | "route_cash";

type Location = {
  locationType: LocationType;
  locationId: number;
  locationName: string;
  expectedAmount: number;
};

export type TreasuryDailyReconciliationEntry = Location & {
  actualAmount: number;
  differenceAmount: number;
};

export type TreasuryDailyReconciliation = {
  id: number;
  reconciledOn: string;
  notes: string;
  expectedTotal: number;
  actualTotal: number;
  differenceTotal: number;
  version: number;
  entries: TreasuryDailyReconciliationEntry[];
};

export type TreasuryDailyActivity = {
  cashCollections: number;
  transferCollections: number;
  loans: number;
  expenses: number;
  payroll: number;
  transfers: number;
};

type ReconciliationRow = {
  id: string;
  reconciled_on: string | Date;
  notes: string;
  expected_total: string;
  actual_total: string;
  difference_total: string;
  version: number;
};

type EntryRow = {
  location_type: LocationType;
  location_id: string;
  location_name: string;
  expected_amount: string;
  actual_amount: string;
  difference_amount: string;
};

function asDate(value: string | Date): string {
  return value instanceof Date ? value.toISOString().slice(0, 10) : value.slice(0, 10);
}

function inputKey(locationType: LocationType, locationId: number): string {
  return `${locationType}:${locationId}`;
}

async function activeLocations(client: PoolClient): Promise<Location[]> {
  const [accounts, routes] = await Promise.all([
    client.query<{ id: string; name: string; balance: string }>(
      `SELECT id, name, balance::text AS balance
       FROM treasury_bank_accounts WHERE is_active = TRUE ORDER BY id FOR SHARE`
    ),
    client.query<{ id: string; name: string; physical_cash: string }>(
      `SELECT id, name, physical_cash::text AS physical_cash
       FROM treasury_routes WHERE is_active = TRUE ORDER BY id FOR SHARE`
    ),
  ]);
  return [
    ...accounts.rows.map((row) => ({
      locationType: "bank_account" as const,
      locationId: Number(row.id),
      locationName: row.name,
      expectedAmount: Number(row.balance),
    })),
    ...routes.rows.map((row) => ({
      locationType: "route_cash" as const,
      locationId: Number(row.id),
      locationName: row.name,
      expectedAmount: Number(row.physical_cash),
    })),
  ];
}

function verifiedEntries(
  locations: Location[],
  input: TreasuryDailyReconciliationInput["entries"]
): TreasuryDailyReconciliationEntry[] {
  const submitted = new Map(input.map((entry) => [inputKey(entry.locationType, entry.locationId), entry]));
  if (locations.length === 0) throw new Error("Crea una cuenta o ruta antes de realizar el cierre.");
  if (submitted.size !== locations.length || locations.some((location) => !submitted.has(inputKey(location.locationType, location.locationId)))) {
    throw new Error("Las cuentas o rutas cambiaron. Actualiza la página antes de guardar el cierre.");
  }
  return locations.map((location) => {
    const actualAmount = submitted.get(inputKey(location.locationType, location.locationId))!.actualAmount;
    return { ...location, actualAmount, differenceAmount: actualAmount - location.expectedAmount };
  });
}

function totals(entries: TreasuryDailyReconciliationEntry[]) {
  return entries.reduce(
    (total, entry) => ({
      expected: total.expected + entry.expectedAmount,
      actual: total.actual + entry.actualAmount,
      difference: total.difference + entry.differenceAmount,
    }),
    { expected: 0, actual: 0, difference: 0 }
  );
}

export async function createTreasuryDailyReconciliation(input: TreasuryDailyReconciliationInput): Promise<void> {
  if (input.reconciledOn !== currentChileIsoDate()) {
    throw new Error("Por seguridad, el primer cierre solo puede hacerse para hoy. Los días anteriores se conservan cuando ya fueron cerrados.");
  }
  const client = await getDatabasePool().connect();
  try {
    await client.query("BEGIN");
    const existing = await client.query("SELECT id FROM treasury_daily_reconciliations WHERE reconciled_on = $1 FOR UPDATE", [input.reconciledOn]);
    if (existing.rowCount) throw new Error("Ese día ya tiene un cierre. Puedes corregirlo desde el mismo formulario.");
    const entries = verifiedEntries(await activeLocations(client), input.entries);
    const summary = totals(entries);
    const header = await client.query<{ id: string }>(
      `INSERT INTO treasury_daily_reconciliations
       (reconciled_on, notes, expected_total, actual_total, difference_total)
       VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [input.reconciledOn, input.notes, summary.expected, summary.actual, summary.difference]
    );
    for (const entry of entries) {
      await client.query(
        `INSERT INTO treasury_daily_reconciliation_entries
         (reconciliation_id, location_type, location_id, location_name, expected_amount, actual_amount, difference_amount)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [header.rows[0].id, entry.locationType, entry.locationId, entry.locationName, entry.expectedAmount, entry.actualAmount, entry.differenceAmount]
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

export async function updateTreasuryDailyReconciliation(input: TreasuryDailyReconciliationMutationInput): Promise<void> {
  const client = await getDatabasePool().connect();
  try {
    await client.query("BEGIN");
    const headerResult = await client.query<ReconciliationRow>(
      `SELECT id, reconciled_on, notes, expected_total::text, actual_total::text, difference_total::text, version
       FROM treasury_daily_reconciliations WHERE reconciled_on = $1 FOR UPDATE`,
      [input.reconciledOn]
    );
    const header = headerResult.rows[0];
    if (!header || header.version !== input.version) {
      throw new Error("Este cierre fue modificado en otro dispositivo. Actualiza la página e inténtalo de nuevo.");
    }
    const entryResult = await client.query<EntryRow>(
      `SELECT location_type, location_id, location_name, expected_amount::text, actual_amount::text, difference_amount::text
       FROM treasury_daily_reconciliation_entries WHERE reconciliation_id = $1 ORDER BY id`,
      [header.id]
    );
    const stored = entryResult.rows.map((row) => ({
      locationType: row.location_type,
      locationId: Number(row.location_id),
      locationName: row.location_name,
      expectedAmount: Number(row.expected_amount),
    }));
    const entries = verifiedEntries(stored, input.entries);
    const summary = totals(entries);
    await client.query(
      `UPDATE treasury_daily_reconciliations
       SET notes = $2, actual_total = $3, difference_total = $4, version = version + 1, updated_at = NOW()
       WHERE id = $1`,
      [header.id, input.notes, summary.actual, summary.difference]
    );
    for (const entry of entries) {
      await client.query(
        `UPDATE treasury_daily_reconciliation_entries
         SET actual_amount = $4, difference_amount = $5
         WHERE reconciliation_id = $1 AND location_type = $2 AND location_id = $3`,
        [header.id, entry.locationType, entry.locationId, entry.actualAmount, entry.differenceAmount]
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

export async function getTreasuryDailyReconciliation(reconciledOn: string): Promise<TreasuryDailyReconciliation | null> {
  const headerResult = await getDatabasePool().query<ReconciliationRow>(
    `SELECT id, reconciled_on, notes, expected_total::text, actual_total::text, difference_total::text, version
     FROM treasury_daily_reconciliations WHERE reconciled_on = $1`,
    [reconciledOn]
  );
  const header = headerResult.rows[0];
  if (!header) return null;
  const entries = await getDatabasePool().query<EntryRow>(
    `SELECT location_type, location_id, location_name, expected_amount::text, actual_amount::text, difference_amount::text
     FROM treasury_daily_reconciliation_entries WHERE reconciliation_id = $1 ORDER BY location_type, location_name`,
    [header.id]
  );
  return {
    id: Number(header.id),
    reconciledOn: asDate(header.reconciled_on),
    notes: header.notes,
    expectedTotal: Number(header.expected_total),
    actualTotal: Number(header.actual_total),
    differenceTotal: Number(header.difference_total),
    version: header.version,
    entries: entries.rows.map((entry) => ({
      locationType: entry.location_type,
      locationId: Number(entry.location_id),
      locationName: entry.location_name,
      expectedAmount: Number(entry.expected_amount),
      actualAmount: Number(entry.actual_amount),
      differenceAmount: Number(entry.difference_amount),
    })),
  };
}

export async function getTreasuryDailyActivity(occurredOn: string): Promise<TreasuryDailyActivity> {
  const [collections, movements] = await Promise.all([
    getDatabasePool().query<{ cash: string; transfer: string }>(
      `SELECT COALESCE(SUM(cash_amount), 0)::text AS cash, COALESCE(SUM(transfer_amount), 0)::text AS transfer
       FROM treasury_collection_reports WHERE occurred_on = $1`,
      [occurredOn]
    ),
    getDatabasePool().query<{ loans: string; expenses: string; payroll: string; transfers: string }>(
      `SELECT
         COALESCE(SUM(amount) FILTER (WHERE movement_type = 'loan'), 0)::text AS loans,
         COALESCE(SUM(amount) FILTER (WHERE movement_type = 'expense'), 0)::text AS expenses,
         COALESCE(SUM(amount) FILTER (WHERE movement_type = 'payroll'), 0)::text AS payroll,
         COALESCE(SUM(amount) FILTER (WHERE movement_type = 'transfer'), 0)::text AS transfers
       FROM treasury_cash_movements WHERE occurred_on = $1`,
      [occurredOn]
    ),
  ]);
  return {
    cashCollections: Number(collections.rows[0]?.cash ?? 0),
    transferCollections: Number(collections.rows[0]?.transfer ?? 0),
    loans: Number(movements.rows[0]?.loans ?? 0),
    expenses: Number(movements.rows[0]?.expenses ?? 0),
    payroll: Number(movements.rows[0]?.payroll ?? 0),
    transfers: Number(movements.rows[0]?.transfers ?? 0),
  };
}
