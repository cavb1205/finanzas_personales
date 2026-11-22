-- Recaudos diarios y salidas de tesorería.
-- Los recaudos afectan solamente efectivo disponible y cuentas bancarias;
-- la Caja Sistema se mantiene como una referencia independiente por ruta.

BEGIN;

CREATE TABLE treasury_collection_reports (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  worker_id BIGINT NOT NULL REFERENCES treasury_workers(id) ON DELETE RESTRICT,
  route_id BIGINT NOT NULL REFERENCES treasury_routes(id) ON DELETE RESTRICT,
  occurred_on DATE NOT NULL CHECK (EXTRACT(ISODOW FROM occurred_on) BETWEEN 1 AND 6),
  cash_amount NUMERIC(18, 0) NOT NULL DEFAULT 0 CHECK (cash_amount >= 0),
  transfer_amount NUMERIC(18, 0) NOT NULL DEFAULT 0 CHECK (transfer_amount >= 0),
  bank_account_id BIGINT REFERENCES treasury_bank_accounts(id) ON DELETE RESTRICT,
  notes TEXT NOT NULL DEFAULT '' CHECK (char_length(notes) <= 300),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (cash_amount + transfer_amount > 0),
  CHECK (
    (transfer_amount = 0 AND bank_account_id IS NULL)
    OR (transfer_amount > 0 AND bank_account_id IS NOT NULL)
  ),
  UNIQUE (worker_id, route_id, occurred_on)
);

CREATE INDEX treasury_collection_reports_worker_date_idx
  ON treasury_collection_reports (worker_id, occurred_on DESC);
CREATE INDEX treasury_collection_reports_route_date_idx
  ON treasury_collection_reports (route_id, occurred_on DESC);

CREATE TABLE treasury_cash_movements (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  occurred_on DATE NOT NULL,
  movement_type TEXT NOT NULL CHECK (movement_type IN ('loan', 'expense', 'transfer', 'payroll')),
  source_type TEXT NOT NULL CHECK (source_type IN ('bank_account', 'route_cash')),
  source_id BIGINT NOT NULL,
  destination_type TEXT CHECK (destination_type IN ('bank_account', 'route_cash')),
  destination_id BIGINT,
  amount NUMERIC(18, 0) NOT NULL CHECK (amount > 0),
  description TEXT NOT NULL CHECK (char_length(btrim(description)) BETWEEN 1 AND 200),
  payroll_week_id BIGINT REFERENCES treasury_payroll_weeks(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (
    (movement_type = 'transfer' AND destination_type IS NOT NULL AND destination_id IS NOT NULL)
    OR (movement_type IN ('loan', 'expense', 'payroll') AND destination_type IS NULL AND destination_id IS NULL)
  ),
  CHECK (
    (movement_type = 'payroll' AND payroll_week_id IS NOT NULL)
    OR (movement_type <> 'payroll' AND payroll_week_id IS NULL)
  )
);

CREATE INDEX treasury_cash_movements_occurred_idx
  ON treasury_cash_movements (occurred_on DESC, id DESC);

-- El recaudo nuevo reemplaza el valor manual de un día cuando ambos existen.
-- Esto evita doble conteo durante la transición al reporte diario.
CREATE VIEW treasury_payroll_daily_totals AS
WITH reported AS (
  SELECT worker_id, occurred_on AS collected_on, SUM(cash_amount + transfer_amount) AS amount
  FROM treasury_collection_reports
  GROUP BY worker_id, occurred_on
)
SELECT reported.worker_id, reported.collected_on, reported.amount
FROM reported
UNION ALL
SELECT week.worker_id, legacy.collected_on, legacy.amount
FROM treasury_payroll_collections AS legacy
INNER JOIN treasury_payroll_weeks AS week ON week.id = legacy.payroll_week_id
WHERE NOT EXISTS (
  SELECT 1
  FROM reported
  WHERE reported.worker_id = week.worker_id
    AND reported.collected_on = legacy.collected_on
);

ALTER TABLE treasury_collection_reports OWNER TO micaja_app;
ALTER TABLE treasury_cash_movements OWNER TO micaja_app;
ALTER TABLE treasury_payroll_daily_totals OWNER TO micaja_app;
ALTER SEQUENCE treasury_collection_reports_id_seq OWNER TO micaja_app;
ALTER SEQUENCE treasury_cash_movements_id_seq OWNER TO micaja_app;

GRANT SELECT, INSERT, UPDATE, DELETE ON treasury_collection_reports, treasury_cash_movements TO micaja_app;
GRANT SELECT ON treasury_payroll_daily_totals TO micaja_app;
GRANT USAGE, SELECT ON SEQUENCE treasury_collection_reports_id_seq, treasury_cash_movements_id_seq TO micaja_app;

COMMIT;
