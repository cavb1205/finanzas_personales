-- Cierres diarios: una foto auditable de lo contabilizado frente al dinero real.
-- No modifica cuentas, efectivo de rutas ni Caja Sistema.

BEGIN;

CREATE TABLE treasury_daily_reconciliations (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  reconciled_on DATE NOT NULL UNIQUE,
  notes TEXT NOT NULL DEFAULT '' CHECK (char_length(notes) <= 500),
  expected_total NUMERIC(18, 0) NOT NULL CHECK (expected_total >= 0),
  actual_total NUMERIC(18, 0) NOT NULL CHECK (actual_total >= 0),
  difference_total NUMERIC(18, 0) NOT NULL,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE treasury_daily_reconciliation_entries (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  reconciliation_id BIGINT NOT NULL REFERENCES treasury_daily_reconciliations(id) ON DELETE CASCADE,
  location_type TEXT NOT NULL CHECK (location_type IN ('bank_account', 'route_cash')),
  location_id BIGINT NOT NULL,
  location_name TEXT NOT NULL CHECK (char_length(btrim(location_name)) BETWEEN 1 AND 80),
  expected_amount NUMERIC(18, 0) NOT NULL CHECK (expected_amount >= 0),
  actual_amount NUMERIC(18, 0) NOT NULL CHECK (actual_amount >= 0),
  difference_amount NUMERIC(18, 0) NOT NULL,
  UNIQUE (reconciliation_id, location_type, location_id)
);

CREATE INDEX treasury_daily_reconciliations_date_idx
  ON treasury_daily_reconciliations (reconciled_on DESC);

ALTER TABLE treasury_daily_reconciliations OWNER TO micaja_app;
ALTER TABLE treasury_daily_reconciliation_entries OWNER TO micaja_app;
ALTER SEQUENCE treasury_daily_reconciliations_id_seq OWNER TO micaja_app;
ALTER SEQUENCE treasury_daily_reconciliation_entries_id_seq OWNER TO micaja_app;

GRANT SELECT, INSERT, UPDATE, DELETE ON treasury_daily_reconciliations, treasury_daily_reconciliation_entries TO micaja_app;
GRANT USAGE, SELECT ON SEQUENCE treasury_daily_reconciliations_id_seq, treasury_daily_reconciliation_entries_id_seq TO micaja_app;

COMMIT;
