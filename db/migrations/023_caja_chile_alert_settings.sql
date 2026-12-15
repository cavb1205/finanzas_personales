-- Preferencias de alertas dentro de la app para Caja Chile (una fila por cuenta).
-- Aditiva: si la fila no existe, la aplicación usa los valores por defecto actuales.
BEGIN;
SET LOCAL lock_timeout = '5s';

CREATE TABLE IF NOT EXISTS cash_alert_settings (
  account_id BIGINT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
  budget_alert_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  budget_threshold_pct SMALLINT NOT NULL DEFAULT 80 CHECK (budget_threshold_pct BETWEEN 50 AND 99),
  deficit_alert_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  unusual_spend_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  unusual_spend_threshold_pct SMALLINT NOT NULL DEFAULT 30 CHECK (unusual_spend_threshold_pct BETWEEN 10 AND 200),
  recurring_alert_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE cash_alert_settings OWNER TO micaja_app;
GRANT SELECT, INSERT, UPDATE ON TABLE cash_alert_settings TO micaja_app;

COMMIT;
