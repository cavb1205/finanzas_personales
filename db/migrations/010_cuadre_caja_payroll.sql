-- Sueldos semanales de trabajadores: recaudo L-S, porcentaje individual y pago trazable.

BEGIN;

CREATE TABLE treasury_workers (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name TEXT NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 80),
  commission_rate NUMERIC(5, 2) NOT NULL DEFAULT 3 CHECK (commission_rate >= 0 AND commission_rate <= 100),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX treasury_workers_active_name_unique
  ON treasury_workers (lower(btrim(name))) WHERE is_active = TRUE;

CREATE TABLE treasury_worker_routes (
  worker_id BIGINT NOT NULL REFERENCES treasury_workers(id) ON DELETE RESTRICT,
  route_id BIGINT NOT NULL REFERENCES treasury_routes(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (worker_id, route_id)
);

CREATE TABLE treasury_payroll_weeks (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  worker_id BIGINT NOT NULL REFERENCES treasury_workers(id) ON DELETE RESTRICT,
  week_start DATE NOT NULL CHECK (EXTRACT(ISODOW FROM week_start) = 1),
  commission_rate NUMERIC(5, 2) NOT NULL CHECK (commission_rate >= 0 AND commission_rate <= 100),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'paid')),
  paid_amount NUMERIC(18, 0) CHECK (paid_amount >= 0),
  paid_at TIMESTAMPTZ,
  payment_source_type TEXT CHECK (payment_source_type IN ('bank_account', 'route_cash')),
  payment_source_id BIGINT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (worker_id, week_start),
  CONSTRAINT treasury_payroll_weeks_payment_check CHECK (
    (status = 'open' AND paid_amount IS NULL AND paid_at IS NULL AND payment_source_type IS NULL AND payment_source_id IS NULL)
    OR (status = 'paid' AND paid_amount IS NOT NULL AND paid_at IS NOT NULL AND payment_source_type IS NOT NULL AND payment_source_id IS NOT NULL)
  )
);

CREATE TABLE treasury_payroll_collections (
  payroll_week_id BIGINT NOT NULL REFERENCES treasury_payroll_weeks(id) ON DELETE RESTRICT,
  collected_on DATE NOT NULL CHECK (EXTRACT(ISODOW FROM collected_on) BETWEEN 1 AND 6),
  amount NUMERIC(18, 0) NOT NULL DEFAULT 0 CHECK (amount >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (payroll_week_id, collected_on)
);

CREATE INDEX treasury_payroll_weeks_open_idx ON treasury_payroll_weeks (status, week_start DESC);
CREATE INDEX treasury_payroll_collections_week_idx ON treasury_payroll_collections (payroll_week_id, collected_on);

ALTER TABLE treasury_workers OWNER TO micaja_app;
ALTER TABLE treasury_worker_routes OWNER TO micaja_app;
ALTER TABLE treasury_payroll_weeks OWNER TO micaja_app;
ALTER TABLE treasury_payroll_collections OWNER TO micaja_app;
ALTER SEQUENCE treasury_workers_id_seq OWNER TO micaja_app;
ALTER SEQUENCE treasury_payroll_weeks_id_seq OWNER TO micaja_app;

GRANT SELECT, INSERT, UPDATE, DELETE ON treasury_workers, treasury_worker_routes, treasury_payroll_weeks, treasury_payroll_collections TO micaja_app;
GRANT USAGE, SELECT ON SEQUENCE treasury_workers_id_seq, treasury_payroll_weeks_id_seq TO micaja_app;

COMMIT;
