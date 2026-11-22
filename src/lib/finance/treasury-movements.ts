import type { PoolClient } from "pg";
import { getDatabasePool } from "@/lib/db";
import type {
  TreasuryCashMovementInput,
  TreasuryCashMovementMutationInput,
  TreasuryCollectionReportInput,
  TreasuryCollectionReportMutationInput,
} from "@/lib/schemas";
import { payrollWeekStartForDate } from "@/lib/finance/treasury-payroll-calculations";
import { buildTreasuryMovementDeltas } from "@/lib/finance/treasury-movement-deltas";

type LocationType = "bank_account" | "route_cash";
type LocationRow = { id: string; name: string; amount: string };
type PayrollWeekRow = { id: string; status: "open" | "paid" };
type ReportRow = {
  id: string;
  worker_id: string;
  route_id: string;
  occurred_on: string | Date;
  cash_amount: string;
  transfer_amount: string;
  bank_account_id: string | null;
  notes: string;
  version: number;
};
type MovementRow = {
  id: string;
  occurred_on: string | Date;
  movement_type: "loan" | "expense" | "transfer" | "payroll";
  source_type: LocationType;
  source_id: string;
  destination_type: LocationType | null;
  destination_id: string | null;
  amount: string;
  description: string;
  version: number;
};

export type TreasuryActivity = {
  id: number;
  kind: "collection" | "loan" | "expense" | "transfer" | "payroll";
  occurredOn: string;
  title: string;
  detail: string;
  amount: number;
  sourceType: LocationType;
  sourceId: number;
  destinationType: LocationType | null;
  destinationId: number | null;
  description: string;
  version: number;
  cashAmount?: number;
  transferAmount?: number;
};

export type TreasuryCollectionReport = {
  id: number;
  workerId: number;
  workerName: string;
  routeId: number;
  routeName: string;
  occurredOn: string;
  cashAmount: number;
  transferAmount: number;
  bankAccountId: number | null;
  bankAccountName: string | null;
  notes: string;
  version: number;
};

function isoDate(value: string | Date): string {
  return value instanceof Date ? value.toISOString().slice(0, 10) : value.slice(0, 10);
}

function tableFor(type: LocationType) {
  return type === "bank_account"
    ? { table: "treasury_bank_accounts", column: "balance", entityType: "bank_account" as const }
    : { table: "treasury_routes", column: "physical_cash", entityType: "route" as const };
}

async function lockLocations(
  client: PoolClient,
  type: LocationType,
  ids: number[]
): Promise<Map<number, LocationRow>> {
  const unique = [...new Set(ids)].sort((left, right) => left - right);
  if (unique.length === 0) return new Map();

  const location = tableFor(type);
  const result = await client.query<LocationRow>(
    `SELECT id, name, ${location.column}::text AS amount
     FROM ${location.table}
     WHERE id = ANY($1::bigint[]) AND is_active = TRUE
     ORDER BY id FOR UPDATE`,
    [unique]
  );
  if (result.rows.length !== unique.length) {
    throw new Error("Una de las cuentas o rutas seleccionadas ya no está disponible");
  }

  return new Map(result.rows.map((row) => [Number(row.id), row]));
}

async function applyLocationDeltas(
  client: PoolClient,
  type: LocationType,
  deltas: Map<number, number>,
  reason: string
) {
  const ids = [...deltas.entries()]
    .filter(([, delta]) => delta !== 0)
    .map(([id]) => id);
  const locations = await lockLocations(client, type, ids);
  const location = tableFor(type);

  for (const id of ids) {
    const current = locations.get(id)!;
    const nextAmount = Number(current.amount) + (deltas.get(id) ?? 0);
    if (nextAmount < 0) {
      throw new Error("La fuente seleccionada no tiene saldo suficiente para este movimiento.");
    }

    await client.query(
      `UPDATE ${location.table}
       SET ${location.column} = $2, version = version + 1, updated_at = NOW()
       WHERE id = $1`,
      [id, nextAmount]
    );
    await client.query(
      `INSERT INTO treasury_change_log (entity_type, entity_id, action, previous_values, next_values)
       VALUES ($1, $2, 'updated', $3::jsonb, $4::jsonb)`,
      [
        location.entityType,
        id,
        JSON.stringify({ name: current.name, amount: Number(current.amount), reason }),
        JSON.stringify({ name: current.name, amount: nextAmount, reason }),
      ]
    );
  }
}

async function ensureWorkerRoute(
  client: PoolClient,
  workerId: number,
  routeId: number
) {
  const result = await client.query<{ commission_rate: string }>(
    `SELECT worker.commission_rate::text
     FROM treasury_workers AS worker
     INNER JOIN treasury_worker_routes AS assignment ON assignment.worker_id = worker.id
     WHERE worker.id = $1 AND assignment.route_id = $2 AND worker.is_active = TRUE`,
    [workerId, routeId]
  );
  const worker = result.rows[0];
  if (!worker) throw new Error("El trabajador no está activo o no tiene esa ruta asignada.");
  return Number(worker.commission_rate);
}

async function ensureOpenPayrollWeek(
  client: PoolClient,
  workerId: number,
  occurredOn: string,
  commissionRate: number
) {
  const weekStart = payrollWeekStartForDate(occurredOn);
  await client.query(
    `INSERT INTO treasury_payroll_weeks (worker_id, week_start, commission_rate)
     VALUES ($1, $2, $3)
     ON CONFLICT (worker_id, week_start) DO NOTHING`,
    [workerId, weekStart, commissionRate]
  );
  const result = await client.query<PayrollWeekRow>(
    `SELECT id, status FROM treasury_payroll_weeks
     WHERE worker_id = $1 AND week_start = $2 FOR UPDATE`,
    [workerId, weekStart]
  );
  const week = result.rows[0];
  if (!week || week.status === "paid") {
    throw new Error("El sueldo de esa semana ya fue pagado y el recaudo no puede modificarse.");
  }
}

function addDelta(target: Map<number, number>, id: number | null, amount: number) {
  if (!id || amount === 0) return;
  target.set(id, (target.get(id) ?? 0) + amount);
}

export async function createTreasuryCollectionReport(
  input: TreasuryCollectionReportInput
): Promise<void> {
  const client = await getDatabasePool().connect();
  try {
    await client.query("BEGIN");
    const rate = await ensureWorkerRoute(client, input.workerId, input.routeId);
    await ensureOpenPayrollWeek(client, input.workerId, input.occurredOn, rate);

    const duplicate = await client.query(
      `SELECT 1 FROM treasury_collection_reports
       WHERE worker_id = $1 AND route_id = $2 AND occurred_on = $3 FOR UPDATE`,
      [input.workerId, input.routeId, input.occurredOn]
    );
    if (duplicate.rowCount) {
      throw new Error("Ya existe un recaudo de este trabajador y ruta para ese día. Edítalo desde la actividad reciente.");
    }

    await applyLocationDeltas(
      client,
      "route_cash",
      new Map([[input.routeId, input.cashAmount]]),
      "Recaudo en efectivo"
    );
    await applyLocationDeltas(
      client,
      "bank_account",
      new Map(input.bankAccountId ? [[input.bankAccountId, input.transferAmount]] : []),
      "Recaudo por transferencia"
    );
    await client.query(
      `INSERT INTO treasury_collection_reports
       (worker_id, route_id, occurred_on, cash_amount, transfer_amount, bank_account_id, notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        input.workerId,
        input.routeId,
        input.occurredOn,
        input.cashAmount,
        input.transferAmount,
        input.bankAccountId,
        input.notes,
      ]
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function updateTreasuryCollectionReport(
  input: TreasuryCollectionReportMutationInput
): Promise<void> {
  const client = await getDatabasePool().connect();
  try {
    await client.query("BEGIN");
    const reportResult = await client.query<ReportRow>(
      `SELECT id, worker_id, route_id, occurred_on, cash_amount::text, transfer_amount::text,
              bank_account_id, notes, version
       FROM treasury_collection_reports WHERE id = $1 FOR UPDATE`,
      [input.id]
    );
    const previous = reportResult.rows[0];
    if (!previous || previous.version !== input.version) {
      throw new Error("Este recaudo fue modificado en otro dispositivo. Actualiza la página e inténtalo de nuevo.");
    }

    const previousOccurredOn = isoDate(previous.occurred_on);
    const previousRate = await ensureWorkerRoute(client, Number(previous.worker_id), Number(previous.route_id));
    await ensureOpenPayrollWeek(client, Number(previous.worker_id), previousOccurredOn, previousRate);
    const newRate = await ensureWorkerRoute(client, input.workerId, input.routeId);
    await ensureOpenPayrollWeek(client, input.workerId, input.occurredOn, newRate);

    const duplicate = await client.query(
      `SELECT 1 FROM treasury_collection_reports
       WHERE worker_id = $1 AND route_id = $2 AND occurred_on = $3 AND id <> $4`,
      [input.workerId, input.routeId, input.occurredOn, input.id]
    );
    if (duplicate.rowCount) {
      throw new Error("Ya existe otro recaudo de este trabajador y ruta para ese día.");
    }

    const routeDeltas = new Map<number, number>();
    addDelta(routeDeltas, Number(previous.route_id), -Number(previous.cash_amount));
    addDelta(routeDeltas, input.routeId, input.cashAmount);
    const bankDeltas = new Map<number, number>();
    addDelta(bankDeltas, previous.bank_account_id ? Number(previous.bank_account_id) : null, -Number(previous.transfer_amount));
    addDelta(bankDeltas, input.bankAccountId, input.transferAmount);
    await applyLocationDeltas(client, "route_cash", routeDeltas, "Corrección de recaudo en efectivo");
    await applyLocationDeltas(client, "bank_account", bankDeltas, "Corrección de recaudo por transferencia");

    await client.query(
      `UPDATE treasury_collection_reports
       SET worker_id = $2, route_id = $3, occurred_on = $4, cash_amount = $5,
           transfer_amount = $6, bank_account_id = $7, notes = $8,
           version = version + 1, updated_at = NOW()
       WHERE id = $1`,
      [
        input.id,
        input.workerId,
        input.routeId,
        input.occurredOn,
        input.cashAmount,
        input.transferAmount,
        input.bankAccountId,
        input.notes,
      ]
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function createTreasuryCashMovement(
  input: TreasuryCashMovementInput
): Promise<void> {
  const client = await getDatabasePool().connect();
  try {
    await client.query("BEGIN");
    const reason = input.movementType === "loan" ? "Nuevo préstamo" : input.movementType === "expense" ? "Gasto" : "Traslado interno";
    if (input.movementType === "transfer" && input.destinationId && input.destinationType) {
      if (input.sourceType === input.destinationType) {
        const deltas = new Map<number, number>();
        addDelta(deltas, input.sourceId, -input.amount);
        addDelta(deltas, input.destinationId, input.amount);
        await applyLocationDeltas(client, input.sourceType, deltas, reason);
      } else if (input.sourceType === "bank_account") {
        await applyLocationDeltas(client, "bank_account", new Map([[input.sourceId, -input.amount]]), reason);
        await applyLocationDeltas(client, "route_cash", new Map([[input.destinationId, input.amount]]), reason);
      } else {
        // Keep the lock order deterministic (bank, then route) across opposite transfers.
        await applyLocationDeltas(client, "bank_account", new Map([[input.destinationId, input.amount]]), reason);
        await applyLocationDeltas(client, "route_cash", new Map([[input.sourceId, -input.amount]]), reason);
      }
    } else {
      await applyLocationDeltas(client, input.sourceType, new Map([[input.sourceId, -input.amount]]), reason);
    }
    await client.query(
      `INSERT INTO treasury_cash_movements
       (occurred_on, movement_type, source_type, source_id, destination_type, destination_id, amount, description)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        input.occurredOn,
        input.movementType,
        input.sourceType,
        input.sourceId,
        input.destinationType,
        input.destinationId,
        input.amount,
        input.description,
      ]
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

function movementInputFromRow(row: MovementRow): TreasuryCashMovementInput {
  if (row.movement_type === "payroll") throw new Error("Los pagos de sueldo se corrigen desde el módulo de Sueldos.");
  return {
    occurredOn: isoDate(row.occurred_on),
    movementType: row.movement_type,
    sourceType: row.source_type,
    sourceId: Number(row.source_id),
    destinationType: row.destination_type,
    destinationId: row.destination_id ? Number(row.destination_id) : null,
    amount: Number(row.amount),
    description: row.description,
  };
}

export async function updateTreasuryCashMovement(
  input: TreasuryCashMovementMutationInput
): Promise<void> {
  const client = await getDatabasePool().connect();
  try {
    await client.query("BEGIN");
    const result = await client.query<MovementRow>(
      `SELECT id, occurred_on, movement_type, source_type, source_id, destination_type,
              destination_id, amount::text, description, version
       FROM treasury_cash_movements WHERE id = $1 FOR UPDATE`,
      [input.id]
    );
    const previous = result.rows[0];
    if (!previous || previous.version !== input.version) {
      throw new Error("Este movimiento fue modificado en otro dispositivo. Actualiza la página e inténtalo de nuevo.");
    }
    const previousInput = movementInputFromRow(previous);
    const deltas = buildTreasuryMovementDeltas(previousInput, input);

    // Mantiene el mismo orden de bloqueo que la creación de traslados cruzados.
    await applyLocationDeltas(client, "bank_account", deltas.bankAccounts, "Corrección de salida o traslado");
    await applyLocationDeltas(client, "route_cash", deltas.routeCash, "Corrección de salida o traslado");
    await client.query(
      `UPDATE treasury_cash_movements
       SET occurred_on = $2, movement_type = $3, source_type = $4, source_id = $5,
           destination_type = $6, destination_id = $7, amount = $8, description = $9,
           version = version + 1, updated_at = NOW()
       WHERE id = $1`,
      [
        input.id,
        input.occurredOn,
        input.movementType,
        input.sourceType,
        input.sourceId,
        input.destinationType,
        input.destinationId,
        input.amount,
        input.description,
      ]
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function getRecentTreasuryActivity(limit = 8): Promise<{
  reports: TreasuryCollectionReport[];
  activity: TreasuryActivity[];
}> {
  const [reportResult, movementResult] = await Promise.all([
    getDatabasePool().query<ReportRow & { worker_name: string; route_name: string; bank_account_name: string | null }>(
      `SELECT report.id, report.worker_id, worker.name AS worker_name, report.route_id,
              route.name AS route_name, report.occurred_on, report.cash_amount::text,
              report.transfer_amount::text, report.bank_account_id, bank.name AS bank_account_name,
              report.notes, report.version
       FROM treasury_collection_reports AS report
       INNER JOIN treasury_workers AS worker ON worker.id = report.worker_id
       INNER JOIN treasury_routes AS route ON route.id = report.route_id
       LEFT JOIN treasury_bank_accounts AS bank ON bank.id = report.bank_account_id
       ORDER BY report.occurred_on DESC, report.updated_at DESC
       LIMIT $1`,
      [limit]
    ),
    getDatabasePool().query<MovementRow & { source_name: string | null; destination_name: string | null }>(
      `SELECT movement.id, movement.occurred_on, movement.movement_type, movement.source_type,
              movement.source_id, movement.destination_type, movement.destination_id,
              movement.amount::text, movement.description, movement.version,
              COALESCE(bank_source.name, route_source.name) AS source_name,
              COALESCE(bank_destination.name, route_destination.name) AS destination_name
       FROM treasury_cash_movements AS movement
       LEFT JOIN treasury_bank_accounts AS bank_source
         ON movement.source_type = 'bank_account' AND bank_source.id = movement.source_id
       LEFT JOIN treasury_routes AS route_source
         ON movement.source_type = 'route_cash' AND route_source.id = movement.source_id
       LEFT JOIN treasury_bank_accounts AS bank_destination
         ON movement.destination_type = 'bank_account' AND bank_destination.id = movement.destination_id
       LEFT JOIN treasury_routes AS route_destination
         ON movement.destination_type = 'route_cash' AND route_destination.id = movement.destination_id
       ORDER BY movement.occurred_on DESC, movement.id DESC
       LIMIT $1`,
      [limit]
    ),
  ]);

  const reports = reportResult.rows.map((row) => ({
    id: Number(row.id),
    workerId: Number(row.worker_id),
    workerName: row.worker_name,
    routeId: Number(row.route_id),
    routeName: row.route_name,
    occurredOn: isoDate(row.occurred_on),
    cashAmount: Number(row.cash_amount),
    transferAmount: Number(row.transfer_amount),
    bankAccountId: row.bank_account_id ? Number(row.bank_account_id) : null,
    bankAccountName: row.bank_account_name,
    notes: row.notes,
    version: row.version,
  }));
  const activity = movementResult.rows.map((row) => ({
    id: Number(row.id),
    kind: row.movement_type,
    occurredOn: isoDate(row.occurred_on),
    title: row.movement_type === "loan" ? "Nuevo préstamo" : row.movement_type === "expense" ? "Gasto" : row.movement_type === "payroll" ? "Pago de sueldo" : "Traslado interno",
    detail: row.movement_type === "transfer" ? `${row.source_name ?? "Origen"} → ${row.destination_name ?? "Destino"}` : `${row.source_name ?? "Fuente"} · ${row.description}`,
    amount: Number(row.amount),
    sourceType: row.source_type,
    sourceId: Number(row.source_id),
    destinationType: row.destination_type,
    destinationId: row.destination_id ? Number(row.destination_id) : null,
    description: row.description,
    version: row.version,
  }));
  return { reports, activity };
}
