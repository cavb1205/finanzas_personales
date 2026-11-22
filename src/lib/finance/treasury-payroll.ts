import { getDatabasePool } from "@/lib/db";
import type { PoolClient } from "pg";
import {
  calculateTreasurySalary,
  currentPayrollWeekStart,
  payrollWeekDays,
} from "@/lib/finance/treasury-payroll-calculations";
import type {
  TreasuryArchiveInput,
  TreasuryPayrollCollectionInput,
  TreasuryPayrollPaymentInput,
  TreasuryWorkerInput,
  TreasuryWorkerMutationInput,
} from "@/lib/schemas";

export type PayrollWorker = {
  id: number;
  name: string;
  commissionRate: number;
  version: number;
  routeIds: number[];
  routeNames: string[];
  days: { collectedOn: string; amount: number }[];
  totalCollected: number;
  salary: number;
  status: "open" | "paid";
  paidAt: string | null;
};

export type TreasuryPayrollWeekSummary = {
  weekStart: string;
  weekEnd: string;
  status: "open" | "paid";
  pendingSalary: number;
  workerCount: number;
  paidAmount: number | null;
  paidAt: string | null;
};

export type TreasuryPayrollOverview = {
  weekStart: string;
  weekEnd: string;
  workers: PayrollWorker[];
  weeks: TreasuryPayrollWeekSummary[];
  accounts: { id: number; name: string; balance: number }[];
  routes: { id: number; name: string; physicalCash: number }[];
  unpaidSalary: number;
};

type WorkerRow = { id: string; name: string; commission_rate: string; version: number; route_ids: string[] | null; route_names: string[] | null };
type WeekRow = { id: string; worker_id: string; commission_rate: string; status: "open" | "paid"; paid_at: string | Date | null };
type WeekSummaryRow = { week_start: string | Date; status: "open" | "paid"; pending_salary: string; worker_count: string; paid_amount: string | null; paid_at: string | Date | null };
type CollectionRow = { payroll_week_id: string; collected_on: string | Date; amount: string };
type SourceRow = { id: string; name: string; amount: string };

function isoDate(value: Date | string): string {
  return value instanceof Date ? value.toISOString().slice(0, 10) : value.slice(0, 10);
}

function duplicateName(error: unknown): never {
  if (typeof error === "object" && error && "code" in error && (error as { code?: string }).code === "23505") throw new Error("Ya existe un trabajador activo con ese nombre");
  throw error;
}

async function payrollTotalForWeek(
  client: PoolClient,
  payrollWeekId: number
): Promise<number> {
  const result = await client.query<{ total: string }>(
    `SELECT COALESCE(SUM(amount), 0)::text AS total
     FROM treasury_payroll_collections
     WHERE payroll_week_id = $1`,
    [payrollWeekId]
  );
  return Number(result.rows[0]?.total ?? 0);
}

async function syncWorkerRoutes(client: PoolClient, workerId: number, routeIds: number[]) {
  const unique = [...new Set(routeIds)];
  if (unique.length) {
    const valid = await client.query<{ id: string }>("SELECT id FROM treasury_routes WHERE id = ANY($1::bigint[]) AND is_active = TRUE", [unique]);
    if (valid.rows.length !== unique.length) throw new Error("Una de las rutas seleccionadas ya no está disponible");
  }
  await client.query("DELETE FROM treasury_worker_routes WHERE worker_id = $1", [workerId]);
  for (const routeId of unique) await client.query("INSERT INTO treasury_worker_routes (worker_id, route_id) VALUES ($1, $2)", [workerId, routeId]);
}

export async function getTreasuryPayrollOverview(weekStart = currentPayrollWeekStart()): Promise<TreasuryPayrollOverview> {
  const days = payrollWeekDays(weekStart);
  const currentWeekStart = currentPayrollWeekStart();
  const [workersResult, weeksResult, weekSummaryResult, collectionsResult, accountsResult, routesResult] = await Promise.all([
    getDatabasePool().query<WorkerRow>(
      `SELECT worker.id, worker.name, worker.commission_rate::text, worker.version,
              ARRAY_REMOVE(ARRAY_AGG(route.id), NULL)::text[] AS route_ids,
              ARRAY_REMOVE(ARRAY_AGG(route.name), NULL)::text[] AS route_names
       FROM treasury_workers worker
       LEFT JOIN treasury_worker_routes assignment ON assignment.worker_id = worker.id
       LEFT JOIN treasury_routes route ON route.id = assignment.route_id
       WHERE worker.is_active = TRUE GROUP BY worker.id ORDER BY worker.name`
    ),
    getDatabasePool().query<WeekRow>("SELECT id, worker_id, commission_rate::text, status, paid_at FROM treasury_payroll_weeks WHERE week_start = $1", [weekStart]),
    getDatabasePool().query<WeekSummaryRow>(
      `SELECT week.week_start,
              CASE WHEN COUNT(*) FILTER (WHERE week.status = 'open') > 0 THEN 'open' ELSE 'paid' END AS status,
              COALESCE(SUM(CASE WHEN week.status = 'open' THEN ROUND(COALESCE(collections.total, 0) * week.commission_rate / 100) ELSE 0 END), 0)::text AS pending_salary,
              COUNT(*)::text AS worker_count,
              COALESCE(SUM(CASE WHEN week.status = 'paid' THEN week.paid_amount ELSE 0 END), 0)::text AS paid_amount,
              MAX(CASE WHEN week.status = 'paid' THEN week.paid_at END) AS paid_at
       FROM treasury_payroll_weeks AS week
       LEFT JOIN (
         SELECT payroll_week_id, SUM(amount) AS total
         FROM treasury_payroll_collections
         GROUP BY payroll_week_id
       ) AS collections ON collections.payroll_week_id = week.id
       WHERE week.status = 'open' OR week.week_start = $1
       GROUP BY week.week_start
       ORDER BY week.week_start DESC`, [currentWeekStart]
    ),
    getDatabasePool().query<CollectionRow>(
      `SELECT collection.payroll_week_id, collection.collected_on, collection.amount::text
       FROM treasury_payroll_collections AS collection
       INNER JOIN treasury_payroll_weeks AS week ON week.id = collection.payroll_week_id
       WHERE week.week_start = $1`,
      [weekStart]
    ),
    getDatabasePool().query<SourceRow>("SELECT id, name, balance::text AS amount FROM treasury_bank_accounts WHERE is_active = TRUE ORDER BY name"),
    getDatabasePool().query<SourceRow>("SELECT id, name, physical_cash::text AS amount FROM treasury_routes WHERE is_active = TRUE ORDER BY name"),
  ]);
  const weeksByWorker = new Map(weeksResult.rows.map((week) => [Number(week.worker_id), week]));
  const collectionsByWeek = new Map<number, Map<string, number>>();
  for (const row of collectionsResult.rows) {
    const id = Number(row.payroll_week_id);
    const entries = collectionsByWeek.get(id) ?? new Map<string, number>();
    entries.set(isoDate(row.collected_on), Number(row.amount));
    collectionsByWeek.set(id, entries);
  }
  const workers = workersResult.rows.map((worker) => {
    const existing = weeksByWorker.get(Number(worker.id));
    const rate = Number(existing?.commission_rate ?? worker.commission_rate);
    const amounts = existing ? collectionsByWeek.get(Number(existing.id)) : undefined;
    const workerDays = days.map((collectedOn) => ({ collectedOn, amount: amounts?.get(collectedOn) ?? 0 }));
    const totalCollected = workerDays.reduce((sum, item) => sum + item.amount, 0);
    return { id: Number(worker.id), name: worker.name, commissionRate: rate, version: worker.version, routeIds: (worker.route_ids ?? []).map(Number), routeNames: worker.route_names ?? [], days: workerDays, totalCollected, salary: calculateTreasurySalary(totalCollected, rate), status: existing?.status ?? "open", paidAt: existing?.paid_at ? isoDate(existing.paid_at) : null };
  });
  const unpaidSalary = workers.filter((worker) => worker.status === "open").reduce((sum, worker) => sum + worker.salary, 0);
  const weekEnd = days.at(-1)!;
  const weeks = weekSummaryResult.rows.map((row) => {
    const start = isoDate(row.week_start);
    return {
      weekStart: start,
      weekEnd: payrollWeekDays(start).at(-1)!,
      status: row.status,
      pendingSalary: Number(row.pending_salary),
      workerCount: Number(row.worker_count),
      paidAmount: row.paid_amount === null ? null : Number(row.paid_amount),
      paidAt: row.paid_at ? isoDate(row.paid_at) : null,
    };
  });
  if (!weeks.some((week) => week.weekStart === currentWeekStart)) {
    weeks.unshift({ weekStart: currentWeekStart, weekEnd: payrollWeekDays(currentWeekStart).at(-1)!, status: "open", pendingSalary: 0, workerCount: 0, paidAmount: null, paidAt: null });
  }
  return { weekStart, weekEnd, workers, weeks, accounts: accountsResult.rows.map((row) => ({ id: Number(row.id), name: row.name, balance: Number(row.amount) })), routes: routesResult.rows.map((row) => ({ id: Number(row.id), name: row.name, physicalCash: Number(row.amount) })), unpaidSalary };
}

export async function createTreasuryWorker(input: TreasuryWorkerInput): Promise<void> {
  const client = await getDatabasePool().connect();
  try { await client.query("BEGIN"); const result = await client.query<{ id: string }>("INSERT INTO treasury_workers (name, commission_rate) VALUES ($1, $2) RETURNING id", [input.name, input.commissionRate]); await syncWorkerRoutes(client, Number(result.rows[0].id), input.routeIds); await client.query("COMMIT"); } catch (error) { await client.query("ROLLBACK"); duplicateName(error); } finally { client.release(); }
}

export async function updateTreasuryWorker(input: TreasuryWorkerMutationInput): Promise<void> {
  const client = await getDatabasePool().connect();
  try { await client.query("BEGIN"); const result = await client.query("UPDATE treasury_workers SET name = $2, commission_rate = $3, version = version + 1, updated_at = NOW() WHERE id = $1 AND version = $4 AND is_active = TRUE", [input.id, input.name, input.commissionRate, input.version]); if (result.rowCount !== 1) throw new Error("Este trabajador fue modificado en otro dispositivo. Actualiza la página e inténtalo de nuevo."); await syncWorkerRoutes(client, input.id, input.routeIds); await client.query("COMMIT"); } catch (error) { await client.query("ROLLBACK"); duplicateName(error); } finally { client.release(); }
}

export async function archiveTreasuryWorker(input: TreasuryArchiveInput): Promise<void> {
  const result = await getDatabasePool().query(
    `UPDATE treasury_workers worker SET is_active = FALSE, version = version + 1, updated_at = NOW()
     WHERE worker.id = $1 AND worker.version = $2 AND worker.is_active = TRUE
       AND NOT EXISTS (SELECT 1 FROM treasury_payroll_weeks week INNER JOIN treasury_payroll_collections collection ON collection.payroll_week_id = week.id WHERE week.worker_id = worker.id AND collection.amount > 0)
       AND NOT EXISTS (SELECT 1 FROM treasury_collection_reports report WHERE report.worker_id = worker.id)
       AND NOT EXISTS (SELECT 1 FROM treasury_payroll_weeks week WHERE week.worker_id = worker.id AND week.status = 'paid')`, [input.id, input.version]
  );
  if (result.rowCount !== 1) throw new Error("Solo puedes archivar un trabajador sin recaudos ni sueldos registrados.");
}

export async function saveTreasuryPayrollCollections(input: TreasuryPayrollCollectionInput): Promise<void> {
  const expectedDays = payrollWeekDays(input.weekStart);
  if (input.days.map((item) => item.collectedOn).toSorted().join() !== expectedDays.join()) throw new Error("Los recaudos deben corresponder de lunes a sábado de la semana seleccionada.");
  const client = await getDatabasePool().connect();
  try {
    await client.query("BEGIN");
    const workerResult = await client.query<{ commission_rate: string }>("SELECT commission_rate::text FROM treasury_workers WHERE id = $1 AND is_active = TRUE FOR UPDATE", [input.workerId]);
    const worker = workerResult.rows[0]; if (!worker) throw new Error("El trabajador no está disponible");
    const weekResult = await client.query<WeekRow>(
      `INSERT INTO treasury_payroll_weeks (worker_id, week_start, commission_rate)
       VALUES ($1, $2, $3) ON CONFLICT (worker_id, week_start) DO UPDATE SET updated_at = NOW()
       RETURNING id, worker_id, commission_rate::text, status, paid_at`, [input.workerId, input.weekStart, worker.commission_rate]
    );
    const week = weekResult.rows[0]; if (week.status === "paid") throw new Error("Este sueldo ya fue pagado y no puede modificarse.");
    for (const day of input.days) await client.query(
      `INSERT INTO treasury_payroll_collections (payroll_week_id, collected_on, amount) VALUES ($1, $2, $3)
       ON CONFLICT (payroll_week_id, collected_on) DO UPDATE SET amount = EXCLUDED.amount, updated_at = NOW()`, [week.id, day.collectedOn, day.amount]
    );
    await client.query("COMMIT");
  } catch (error) { await client.query("ROLLBACK"); throw error; } finally { client.release(); }
}

export async function payTreasuryPayroll(input: TreasuryPayrollPaymentInput): Promise<void> {
  const client = await getDatabasePool().connect();
  try {
    await client.query("BEGIN");
    const weekResult = await client.query<WeekRow>("SELECT id, worker_id, commission_rate::text, status, paid_at FROM treasury_payroll_weeks WHERE worker_id = $1 AND week_start = $2 FOR UPDATE", [input.workerId, input.weekStart]);
    const week = weekResult.rows[0]; if (!week || week.status === "paid") throw new Error("No hay un sueldo pendiente para pagar.");
    const collected = await payrollTotalForWeek(client, Number(week.id));
    const amount = calculateTreasurySalary(collected, Number(week.commission_rate)); if (amount <= 0) throw new Error("Registra un recaudo mayor a cero antes de pagar el sueldo.");
    const sourceQuery = input.sourceType === "bank_account" ? "SELECT id, name, balance::text AS amount FROM treasury_bank_accounts WHERE id = $1 AND is_active = TRUE FOR UPDATE" : "SELECT id, name, physical_cash::text AS amount FROM treasury_routes WHERE id = $1 AND is_active = TRUE FOR UPDATE";
    const sourceResult = await client.query<SourceRow>(sourceQuery, [input.sourceId]); const source = sourceResult.rows[0];
    if (!source) throw new Error("La fuente de pago no está disponible"); if (Number(source.amount) < amount) throw new Error("La fuente seleccionada no tiene saldo suficiente para pagar este sueldo.");
    if (input.sourceType === "bank_account") await client.query("UPDATE treasury_bank_accounts SET balance = balance - $2, version = version + 1, updated_at = NOW() WHERE id = $1", [input.sourceId, amount]);
    else await client.query("UPDATE treasury_routes SET physical_cash = physical_cash - $2, version = version + 1, updated_at = NOW() WHERE id = $1", [input.sourceId, amount]);
    await client.query(
      `INSERT INTO treasury_change_log (entity_type, entity_id, action, previous_values, next_values)
       VALUES ($1, $2, 'updated', $3::jsonb, $4::jsonb)`,
      [
        input.sourceType === "bank_account" ? "bank_account" : "route",
        input.sourceId,
        JSON.stringify({ name: source.name, amount: Number(source.amount), reason: "Pago de sueldo" }),
        JSON.stringify({ name: source.name, amount: Number(source.amount) - amount, reason: "Pago de sueldo", payrollWeekId: Number(week.id) }),
      ]
    );
    await client.query(
      `INSERT INTO treasury_cash_movements
       (occurred_on, movement_type, source_type, source_id, amount, description, payroll_week_id)
       VALUES (CURRENT_DATE, 'payroll', $1, $2, $3, 'Pago de sueldo', $4)`,
      [input.sourceType, input.sourceId, amount, week.id]
    );
    await client.query("UPDATE treasury_payroll_weeks SET status = 'paid', paid_amount = $2, paid_at = NOW(), payment_source_type = $3, payment_source_id = $4, updated_at = NOW() WHERE id = $1", [week.id, amount, input.sourceType, input.sourceId]);
    await client.query("COMMIT");
  } catch (error) { await client.query("ROLLBACK"); throw error; } finally { client.release(); }
}
