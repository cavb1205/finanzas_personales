import type { PoolClient } from "pg";
import { getDatabasePool } from "@/lib/db";
import type { TreasurySystemSync } from "@/lib/finance/cash-reconciliation";
import { scaleMyMoneySystemCash } from "@/lib/finance/my-money-scale";

type LinkedRoute = { id: string; name: string; system_cash: string; my_money_store_id: string; my_money_scale: number };
type SyncStateRow = { last_attempt_at: string | Date | null; last_success_at: string | Date | null; last_error: string | null; last_synced_routes: number };

function iso(value: string | Date | null): string | null {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function missingConfiguration(message = "Vincula el ID de my-money-app en cada ruta para sincronizar Caja Sistema."): TreasurySystemSync {
  return { status: "not_configured", lastAttemptAt: null, lastSuccessAt: null, message, syncedRoutes: 0 };
}

function integrationConfig() {
  const baseUrl = process.env.MY_MONEY_API_URL?.trim().replace(/\/+$/, "");
  const username = process.env.MY_MONEY_USERNAME;
  const password = process.env.MY_MONEY_PASSWORD;
  if (!baseUrl || !username || !password) return null;
  const url = new URL(baseUrl);
  if (url.protocol !== "https:") throw new Error("La URL de my-money-app debe usar HTTPS.");
  return { baseUrl, username, password };
}

async function requestJson(url: string, init: RequestInit): Promise<unknown> {
  const response = await fetch(url, { ...init, signal: AbortSignal.timeout(8_000), cache: "no-store" });
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) throw new Error("my-money-app no permitió consultar las cajas.");
  return body;
}

function extractSystemCash(payload: unknown): number {
  const candidate = typeof payload === "object" && payload !== null
    ? (payload as { tienda?: { caja?: unknown }; caja?: unknown }).tienda?.caja ?? (payload as { caja?: unknown }).caja
    : undefined;
  const value = typeof candidate === "string" || typeof candidate === "number" ? Number(candidate) : Number.NaN;
  if (!Number.isFinite(value)) throw new Error("my-money-app devolvió una Caja Sistema inválida.");
  return value;
}

async function updateState(client: PoolClient, state: { success: boolean; message: string | null; syncedRoutes: number }) {
  await client.query(
    `INSERT INTO treasury_system_sync_state (id, last_attempt_at, last_success_at, last_error, last_synced_routes)
     VALUES (TRUE, NOW(), CASE WHEN $1 THEN NOW() ELSE NULL END, $2, $3)
     ON CONFLICT (id) DO UPDATE SET
       last_attempt_at = NOW(),
       last_success_at = CASE WHEN $1 THEN NOW() ELSE treasury_system_sync_state.last_success_at END,
       last_error = $2,
       last_synced_routes = $3`,
    [state.success, state.message, state.syncedRoutes]
  );
}

async function readState(): Promise<TreasurySystemSync> {
  const result = await getDatabasePool().query<SyncStateRow>(
    "SELECT last_attempt_at, last_success_at, last_error, last_synced_routes FROM treasury_system_sync_state WHERE id = TRUE"
  );
  const row = result.rows[0];
  if (!row) return missingConfiguration();
  return {
    status: row.last_error ? "error" : "configured",
    lastAttemptAt: iso(row.last_attempt_at),
    lastSuccessAt: iso(row.last_success_at),
    message: row.last_error,
    syncedRoutes: row.last_synced_routes,
  };
}

/**
 * Estado de la sincronización sin llamar a my-money-app. La página de Cuadre de
 * Caja lo usa para mostrarse de inmediato con el último valor guardado; la
 * sincronización real se lanza después desde el navegador.
 */
export async function getMyMoneySyncStatus(): Promise<TreasurySystemSync> {
  const linked = await getDatabasePool().query<{ count: string }>(
    "SELECT COUNT(*)::text AS count FROM treasury_routes WHERE is_active = TRUE AND my_money_store_id IS NOT NULL"
  );
  if (Number(linked.rows[0]?.count ?? 0) === 0) return missingConfiguration();
  let integration: ReturnType<typeof integrationConfig>;
  try {
    integration = integrationConfig();
  } catch (error) {
    return missingConfiguration(error instanceof Error ? error.message : undefined);
  }
  if (!integration) return missingConfiguration("Faltan las credenciales seguras de my-money-app en producción.");
  return readState();
}

export async function syncMyMoneySystemCash(): Promise<TreasurySystemSync> {
  const linked = await getDatabasePool().query<LinkedRoute>(
    `SELECT id, name, system_cash::text, my_money_store_id, my_money_scale
     FROM treasury_routes WHERE is_active = TRUE AND my_money_store_id IS NOT NULL ORDER BY id`
  );
  if (linked.rows.length === 0) return missingConfiguration();
  const integration = integrationConfig();
  if (!integration) return missingConfiguration("Faltan las credenciales seguras de my-money-app en producción.");

  try {
    const session = await requestJson(`${integration.baseUrl}/login/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: integration.username, password: integration.password }),
    });
    const token = typeof session === "object" && session !== null && typeof (session as { token?: unknown }).token === "string"
      ? (session as { token: string }).token
      : null;
    if (!token) throw new Error("my-money-app no devolvió una sesión válida.");

    const balances = await Promise.all(linked.rows.map(async (route) => {
      const payload = await requestJson(`${integration.baseUrl}/tiendas/detail/admin/${route.my_money_store_id}/`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const rawCash = extractSystemCash(payload);
      return { route, rawCash, systemCash: scaleMyMoneySystemCash(rawCash, route.my_money_scale) };
    }));

    const client = await getDatabasePool().connect();
    try {
      await client.query("BEGIN");
      for (const item of balances) {
        const locked = await client.query<LinkedRoute>(
          `SELECT id, name, system_cash::text, my_money_store_id, my_money_scale
           FROM treasury_routes WHERE id = $1 AND is_active = TRUE FOR UPDATE`,
          [item.route.id]
        );
        const route = locked.rows[0];
        if (!route || route.my_money_store_id !== item.route.my_money_store_id || route.my_money_scale !== item.route.my_money_scale) {
          throw new Error("Una ruta cambió durante la sincronización. Inténtalo otra vez.");
        }
        if (Number(route.system_cash) !== item.systemCash) {
          await client.query(
            "UPDATE treasury_routes SET system_cash = $2, version = version + 1, updated_at = NOW() WHERE id = $1",
            [route.id, item.systemCash]
          );
          await client.query(
            `INSERT INTO treasury_change_log (entity_type, entity_id, action, previous_values, next_values)
             VALUES ('route', $1, 'updated', $2::jsonb, $3::jsonb)`,
            [route.id, JSON.stringify({ name: route.name, systemCash: Number(route.system_cash), reason: "Sincronización my-money-app" }), JSON.stringify({ name: route.name, sourceSystemCash: item.rawCash, scale: item.route.my_money_scale, systemCash: item.systemCash, reason: "Sincronización my-money-app" })]
          );
        }
      }
      await updateState(client, { success: true, message: null, syncedRoutes: balances.length });
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
    return await readState();
  } catch {
    const client = await getDatabasePool().connect();
    try {
      await client.query("BEGIN");
      await updateState(client, { success: false, message: "No se pudo consultar my-money-app. Se conserva el último valor sincronizado.", syncedRoutes: 0 });
      await client.query("COMMIT");
    } catch {
      await client.query("ROLLBACK");
    } finally {
      client.release();
    }
    return await readState();
  }
}
