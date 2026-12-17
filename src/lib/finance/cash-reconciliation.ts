import { getDatabasePool } from "@/lib/db";
import type { PoolClient } from "pg";
import {
  getRecentTreasuryActivity,
  type TreasuryActivity,
  type TreasuryCollectionReport,
} from "@/lib/finance/treasury-movements";
import type {
  TreasuryArchiveInput,
  TreasuryBankAccountInput,
  TreasuryBankAccountMutationInput,
  TreasuryRouteInput,
  TreasuryRouteMutationInput,
} from "@/lib/schemas";

export type TreasuryBankAccount = {
  id: number;
  name: string;
  balance: number;
  version: number;
  updatedAt: string;
};

export type TreasuryRoute = {
  id: number;
  name: string;
  systemCash: number;
  physicalCash: number;
  myMoneyStoreId: number | null;
  myMoneyScale: 1 | 1000;
  version: number;
  updatedAt: string;
};

export type TreasurySystemSync = {
  status: "configured" | "not_configured" | "error";
  lastAttemptAt: string | null;
  lastSuccessAt: string | null;
  message: string | null;
  syncedRoutes: number;
};

export type CashReconciliationOverview = {
  accounts: TreasuryBankAccount[];
  routes: TreasuryRoute[];
  bankBalance: number;
  physicalCash: number;
  systemCash: number;
  immediatelyLendable: number;
  unpaidPayroll: number;
  netLendable: number;
  differenceAgainstSystem: number;
  lastUpdatedAt: string | null;
  workers: { id: number; name: string; routeIds: number[] }[];
  recentReports: TreasuryCollectionReport[];
  recentActivity: TreasuryActivity[];
  systemSync: TreasurySystemSync;
};

/**
 * Read-only treasury snapshot for the global dashboard.
 *
 * Cuadre de Caja is responsible for synchronising Caja Sistema with
 * my-money-app. The global dashboard must not trigger that external mutation
 * on every visit, so it reads the latest values already stored in PostgreSQL.
 */
export type TreasuryDashboardSummary = {
  bankBalance: number;
  physicalCash: number;
  systemCash: number;
  immediatelyLendable: number;
  unpaidPayroll: number;
  /** Parte de `unpaidPayroll` cuyo sábado de pago ya llegó (Santiago). */
  duePayroll: number;
  netLendable: number;
  differenceAgainstSystem: number;
  lastUpdatedAt: string | null;
};

type BankAccountRow = {
  id: string;
  name: string;
  balance: string;
  version: number;
  updated_at: string | Date;
};

type RouteRow = {
  id: string;
  name: string;
  system_cash: string;
  physical_cash: string;
  my_money_store_id: string | null;
  my_money_scale: number;
  version: number;
  updated_at: string | Date;
};

type WorkerOptionRow = { id: string; name: string; route_ids: string[] | null };

function iso(value: string | Date): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function accountFromRow(row: BankAccountRow): TreasuryBankAccount {
  return { id: Number(row.id), name: row.name, balance: Number(row.balance), version: row.version, updatedAt: iso(row.updated_at) };
}

function routeFromRow(row: RouteRow): TreasuryRoute {
  return {
    id: Number(row.id),
    name: row.name,
    systemCash: Number(row.system_cash),
    physicalCash: Number(row.physical_cash),
    myMoneyStoreId: row.my_money_store_id ? Number(row.my_money_store_id) : null,
    myMoneyScale: row.my_money_scale === 1000 ? 1000 : 1,
    version: row.version,
    updatedAt: iso(row.updated_at),
  };
}

function mutationMessage(error: unknown): never {
  if (typeof error === "object" && error && "code" in error && (error as { code?: string }).code === "23505") {
    throw new Error("Ya existe una cuenta o ruta activa con ese nombre");
  }
  throw error;
}

async function addLog(
  entityType: "bank_account" | "route",
  entityId: number,
  action: "created" | "updated" | "archived",
  previousValues: object | null,
  nextValues: object,
  client: PoolClient
) {
  await client.query(
    `INSERT INTO treasury_change_log (entity_type, entity_id, action, previous_values, next_values)
     VALUES ($1, $2, $3, $4::jsonb, $5::jsonb)`,
    [entityType, entityId, action, previousValues ? JSON.stringify(previousValues) : null, JSON.stringify(nextValues)]
  );
}

export async function getCashReconciliationOverview(): Promise<CashReconciliationOverview> {
  // No se espera a my-money-app: la página muestra el último valor guardado y el
  // navegador pide la sincronización en segundo plano (ver CashReconciliationManager).
  const { getMyMoneySyncStatus } = await import("@/lib/finance/my-money-system-sync");
  const [systemSync, accountResult, routeResult, payrollResult, workerResult, recent] = await Promise.all([
    getMyMoneySyncStatus(),
    getDatabasePool().query<BankAccountRow>(
      "SELECT id, name, balance::text, version, updated_at FROM treasury_bank_accounts WHERE is_active = TRUE ORDER BY name"
    ),
    getDatabasePool().query<RouteRow>(
      "SELECT id, name, system_cash::text, physical_cash::text, my_money_store_id, my_money_scale, version, updated_at FROM treasury_routes WHERE is_active = TRUE ORDER BY name"
    ),
    getDatabasePool().query<{ unpaid_payroll: string }>(
      `SELECT COALESCE(SUM(ROUND(COALESCE(collections.total, 0) * week.commission_rate / 100)), 0)::text AS unpaid_payroll
       FROM treasury_payroll_weeks AS week
       LEFT JOIN (
         SELECT payroll_week_id, SUM(amount) AS total
         FROM treasury_payroll_collections
         GROUP BY payroll_week_id
       ) AS collections ON collections.payroll_week_id = week.id
       WHERE week.status = 'open'`
    ),
    getDatabasePool().query<WorkerOptionRow>(
      `SELECT worker.id, worker.name, ARRAY_AGG(assignment.route_id)::text[] AS route_ids
       FROM treasury_workers AS worker
       LEFT JOIN treasury_worker_routes AS assignment ON assignment.worker_id = worker.id
       WHERE worker.is_active = TRUE
       GROUP BY worker.id
       ORDER BY worker.name`
    ),
    getRecentTreasuryActivity(),
  ]);
  const accounts = accountResult.rows.map(accountFromRow);
  const routes = routeResult.rows.map(routeFromRow);
  const bankBalance = accounts.reduce((sum, account) => sum + account.balance, 0);
  const physicalCash = routes.reduce((sum, route) => sum + route.physicalCash, 0);
  const systemCash = routes.reduce((sum, route) => sum + route.systemCash, 0);
  const immediatelyLendable = bankBalance + physicalCash;
  const unpaidPayroll = Number(payrollResult.rows[0]?.unpaid_payroll ?? 0);
  const netLendable = immediatelyLendable - unpaidPayroll;
  const timestamps = [...accounts, ...routes].map((item) => item.updatedAt).toSorted().at(-1) ?? null;
  const workers = workerResult.rows.map((worker) => ({
    id: Number(worker.id),
    name: worker.name,
    routeIds: (worker.route_ids ?? []).map(Number),
  }));
  return {
    accounts,
    routes,
    bankBalance,
    physicalCash,
    systemCash,
    immediatelyLendable,
    unpaidPayroll,
    netLendable,
    differenceAgainstSystem: immediatelyLendable - systemCash,
    lastUpdatedAt: timestamps,
    workers,
    recentReports: recent.reports,
    recentActivity: recent.activity,
    systemSync,
  };
}

function santiagoDate(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export async function getTreasuryDashboardSummary(): Promise<TreasuryDashboardSummary> {
  const [balanceResult, payrollResult, updatedResult] = await Promise.all([
    getDatabasePool().query<{ bank_balance: string; physical_cash: string; system_cash: string }>(
      `SELECT
         (SELECT COALESCE(SUM(balance), 0) FROM treasury_bank_accounts WHERE is_active = TRUE)::text AS bank_balance,
         (SELECT COALESCE(SUM(physical_cash), 0) FROM treasury_routes WHERE is_active = TRUE)::text AS physical_cash,
         (SELECT COALESCE(SUM(system_cash), 0) FROM treasury_routes WHERE is_active = TRUE)::text AS system_cash`
    ),
    getDatabasePool().query<{ unpaid_payroll: string; due_payroll: string }>(
      `SELECT
         COALESCE(SUM(ROUND(COALESCE(collections.total, 0) * week.commission_rate / 100)), 0)::text AS unpaid_payroll,
         COALESCE(SUM(ROUND(COALESCE(collections.total, 0) * week.commission_rate / 100)) FILTER (WHERE week.week_start + 5 <= $1::date), 0)::text AS due_payroll
       FROM treasury_payroll_weeks AS week
       LEFT JOIN (
         SELECT payroll_week_id, SUM(amount) AS total
         FROM treasury_payroll_collections
         GROUP BY payroll_week_id
       ) AS collections ON collections.payroll_week_id = week.id
       WHERE week.status = 'open'`,
      [santiagoDate()]
    ),
    getDatabasePool().query<{ updated_at: string | Date }>(
      `SELECT MAX(updated_at) AS updated_at
       FROM (
         SELECT updated_at FROM treasury_bank_accounts WHERE is_active = TRUE
         UNION ALL
         SELECT updated_at FROM treasury_routes WHERE is_active = TRUE
       ) AS changes`
    ),
  ]);
  const bankBalance = Number(balanceResult.rows[0]?.bank_balance ?? 0);
  const physicalCash = Number(balanceResult.rows[0]?.physical_cash ?? 0);
  const systemCash = Number(balanceResult.rows[0]?.system_cash ?? 0);
  const unpaidPayroll = Number(payrollResult.rows[0]?.unpaid_payroll ?? 0);
  const duePayroll = Number(payrollResult.rows[0]?.due_payroll ?? 0);
  const immediatelyLendable = bankBalance + physicalCash;
  return {
    bankBalance,
    physicalCash,
    systemCash,
    immediatelyLendable,
    unpaidPayroll,
    duePayroll,
    netLendable: immediatelyLendable - unpaidPayroll,
    differenceAgainstSystem: immediatelyLendable - systemCash,
    lastUpdatedAt: updatedResult.rows[0]?.updated_at ? iso(updatedResult.rows[0].updated_at) : null,
  };
}

export async function createTreasuryBankAccount(input: TreasuryBankAccountInput): Promise<void> {
  const client = await getDatabasePool().connect();
  try {
    await client.query("BEGIN");
    const result = await client.query<BankAccountRow>(
      `INSERT INTO treasury_bank_accounts (name, balance) VALUES ($1, $2)
       RETURNING id, name, balance::text, version, updated_at`,
      [input.name, input.balance]
    );
    const account = accountFromRow(result.rows[0]);
    await addLog("bank_account", account.id, "created", null, account, client);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    mutationMessage(error);
  } finally {
    client.release();
  }
}

export async function updateTreasuryBankAccount(input: TreasuryBankAccountMutationInput): Promise<void> {
  const client = await getDatabasePool().connect();
  try {
    await client.query("BEGIN");
    const previousResult = await client.query<BankAccountRow>(
      "SELECT id, name, balance::text, version, updated_at FROM treasury_bank_accounts WHERE id = $1 AND is_active = TRUE FOR UPDATE",
      [input.id]
    );
    const previous = previousResult.rows[0];
    if (!previous || previous.version !== input.version) throw new Error("Esta cuenta fue modificada en otro dispositivo. Actualiza la página e inténtalo de nuevo.");
    const result = await client.query<BankAccountRow>(
      `UPDATE treasury_bank_accounts SET name = $2, balance = $3, version = version + 1, updated_at = NOW()
       WHERE id = $1 RETURNING id, name, balance::text, version, updated_at`,
      [input.id, input.name, input.balance]
    );
    const account = accountFromRow(result.rows[0]);
    await addLog("bank_account", account.id, "updated", accountFromRow(previous), account, client);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    mutationMessage(error);
  } finally {
    client.release();
  }
}

export async function archiveTreasuryBankAccount(input: TreasuryArchiveInput): Promise<void> {
  const client = await getDatabasePool().connect();
  try {
    await client.query("BEGIN");
    const previousResult = await client.query<BankAccountRow>(
      "SELECT id, name, balance::text, version, updated_at FROM treasury_bank_accounts WHERE id = $1 AND is_active = TRUE FOR UPDATE",
      [input.id]
    );
    const previous = previousResult.rows[0];
    if (!previous || previous.version !== input.version || Number(previous.balance) !== 0) {
      throw new Error("Solo puedes archivar una cuenta en cero y sin cambios pendientes.");
    }
    const result = await client.query<BankAccountRow>(
      `UPDATE treasury_bank_accounts SET is_active = FALSE, version = version + 1, updated_at = NOW()
       WHERE id = $1
       RETURNING id, name, balance::text, version, updated_at`,
      [input.id]
    );
    const account = result.rows[0];
    if (!account) throw new Error("Solo puedes archivar una cuenta en cero y sin cambios pendientes.");
    await addLog("bank_account", Number(account.id), "archived", accountFromRow(previous), { ...accountFromRow(account), isActive: false }, client);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function createTreasuryRoute(input: TreasuryRouteInput): Promise<void> {
  const client = await getDatabasePool().connect();
  try {
    await client.query("BEGIN");
    const result = await client.query<RouteRow>(
      `INSERT INTO treasury_routes (name, system_cash, physical_cash, my_money_store_id, my_money_scale) VALUES ($1, $2, $3, $4, $5)
       RETURNING id, name, system_cash::text, physical_cash::text, my_money_store_id, my_money_scale, version, updated_at`,
      [input.name, input.systemCash, input.physicalCash, input.myMoneyStoreId, input.myMoneyScale]
    );
    const route = routeFromRow(result.rows[0]);
    await addLog("route", route.id, "created", null, route, client);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    mutationMessage(error);
  } finally {
    client.release();
  }
}

export async function updateTreasuryRoute(input: TreasuryRouteMutationInput): Promise<void> {
  const client = await getDatabasePool().connect();
  try {
    await client.query("BEGIN");
    const previousResult = await client.query<RouteRow>(
      "SELECT id, name, system_cash::text, physical_cash::text, my_money_store_id, my_money_scale, version, updated_at FROM treasury_routes WHERE id = $1 AND is_active = TRUE FOR UPDATE",
      [input.id]
    );
    const previous = previousResult.rows[0];
    if (!previous || previous.version !== input.version) throw new Error("Esta ruta fue modificada en otro dispositivo. Actualiza la página e inténtalo de nuevo.");
    const result = await client.query<RouteRow>(
      `UPDATE treasury_routes SET name = $2, system_cash = $3, physical_cash = $4, my_money_store_id = $5, my_money_scale = $6, version = version + 1, updated_at = NOW()
       WHERE id = $1 RETURNING id, name, system_cash::text, physical_cash::text, my_money_store_id, my_money_scale, version, updated_at`,
      [input.id, input.name, input.systemCash, input.physicalCash, input.myMoneyStoreId, input.myMoneyScale]
    );
    const route = routeFromRow(result.rows[0]);
    await addLog("route", route.id, "updated", routeFromRow(previous), route, client);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    mutationMessage(error);
  } finally {
    client.release();
  }
}

export async function archiveTreasuryRoute(input: TreasuryArchiveInput): Promise<void> {
  const client = await getDatabasePool().connect();
  try {
    await client.query("BEGIN");
    const previousResult = await client.query<RouteRow>(
      "SELECT id, name, system_cash::text, physical_cash::text, my_money_store_id, my_money_scale, version, updated_at FROM treasury_routes WHERE id = $1 AND is_active = TRUE FOR UPDATE",
      [input.id]
    );
    const previous = previousResult.rows[0];
    if (!previous || previous.version !== input.version || Number(previous.system_cash) !== 0 || Number(previous.physical_cash) !== 0) {
      throw new Error("Solo puedes archivar una ruta con Caja sistema y efectivo en cero.");
    }
    const result = await client.query<RouteRow>(
      `UPDATE treasury_routes SET is_active = FALSE, version = version + 1, updated_at = NOW()
       WHERE id = $1
       RETURNING id, name, system_cash::text, physical_cash::text, my_money_store_id, my_money_scale, version, updated_at`,
      [input.id]
    );
    const route = result.rows[0];
    if (!route) throw new Error("Solo puedes archivar una ruta con Caja sistema y efectivo en cero.");
    await addLog("route", Number(route.id), "archived", routeFromRow(previous), { ...routeFromRow(route), isActive: false }, client);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
