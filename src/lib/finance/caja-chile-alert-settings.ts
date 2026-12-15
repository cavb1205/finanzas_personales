import { getDatabasePool } from "@/lib/db";
import { DEFAULT_ALERT_SETTINGS, type CajaChileAlertSettings } from "./caja-chile-alert-defaults";

export { DEFAULT_ALERT_SETTINGS, type CajaChileAlertSettings };

const CHILE_ACCOUNT_SLUG = "caja-chile";
const UNDEFINED_TABLE = "42P01";

type SettingsRow = {
  budget_alert_enabled: boolean;
  budget_threshold_pct: number;
  deficit_alert_enabled: boolean;
  unusual_spend_enabled: boolean;
  unusual_spend_threshold_pct: number;
  recurring_alert_enabled: boolean;
};

function isCajaChilePostgresEnabled(): boolean {
  const provider = process.env.CASH_CHILE_DATA_SOURCE ?? process.env.FINANCE_DATA_SOURCE ?? "sheets";
  return provider === "postgres";
}

function isUndefinedTable(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: string }).code === UNDEFINED_TABLE;
}

/**
 * Lee las preferencias de alertas. Si no hay PostgreSQL, la fila aún no existe o la
 * migración 023 todavía no se aplicó, devuelve los valores por defecto sin fallar.
 */
export async function getCajaChileAlertSettings(): Promise<CajaChileAlertSettings> {
  if (!isCajaChilePostgresEnabled()) return DEFAULT_ALERT_SETTINGS;
  try {
    const { rows } = await getDatabasePool().query<SettingsRow>(
      `SELECT settings.budget_alert_enabled, settings.budget_threshold_pct, settings.deficit_alert_enabled,
              settings.unusual_spend_enabled, settings.unusual_spend_threshold_pct, settings.recurring_alert_enabled
       FROM cash_alert_settings AS settings
       INNER JOIN accounts AS account ON account.id = settings.account_id
       WHERE account.slug = $1`,
      [CHILE_ACCOUNT_SLUG]
    );
    const row = rows[0];
    if (!row) return DEFAULT_ALERT_SETTINGS;
    return {
      budgetAlertEnabled: row.budget_alert_enabled,
      budgetThresholdPct: Number(row.budget_threshold_pct),
      deficitAlertEnabled: row.deficit_alert_enabled,
      unusualSpendEnabled: row.unusual_spend_enabled,
      unusualSpendThresholdPct: Number(row.unusual_spend_threshold_pct),
      recurringAlertEnabled: row.recurring_alert_enabled,
    };
  } catch (error) {
    if (isUndefinedTable(error)) return DEFAULT_ALERT_SETTINGS;
    throw error;
  }
}

export async function saveCajaChileAlertSettings(settings: CajaChileAlertSettings): Promise<void> {
  if (!isCajaChilePostgresEnabled()) throw new Error("Las alertas configurables requieren PostgreSQL en Caja Chile");
  let result;
  try {
    result = await getDatabasePool().query(
      `INSERT INTO cash_alert_settings
         (account_id, budget_alert_enabled, budget_threshold_pct, deficit_alert_enabled,
          unusual_spend_enabled, unusual_spend_threshold_pct, recurring_alert_enabled)
       SELECT id, $2, $3, $4, $5, $6, $7 FROM accounts WHERE slug = $1
       ON CONFLICT (account_id) DO UPDATE SET
         budget_alert_enabled = EXCLUDED.budget_alert_enabled,
         budget_threshold_pct = EXCLUDED.budget_threshold_pct,
         deficit_alert_enabled = EXCLUDED.deficit_alert_enabled,
         unusual_spend_enabled = EXCLUDED.unusual_spend_enabled,
         unusual_spend_threshold_pct = EXCLUDED.unusual_spend_threshold_pct,
         recurring_alert_enabled = EXCLUDED.recurring_alert_enabled,
         updated_at = NOW()`,
      [
        CHILE_ACCOUNT_SLUG,
        settings.budgetAlertEnabled,
        settings.budgetThresholdPct,
        settings.deficitAlertEnabled,
        settings.unusualSpendEnabled,
        settings.unusualSpendThresholdPct,
        settings.recurringAlertEnabled,
      ]
    );
  } catch (error) {
    if (isUndefinedTable(error)) throw new Error("Falta aplicar la migración de alertas en la base de datos");
    throw error;
  }
  if (result.rowCount !== 1) throw new Error("No se encontró la cuenta Caja Chile");
}
