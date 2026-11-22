-- Cuadre de Caja: tesorería chilena independiente de Caja Chile.
-- Mantiene la posición actual y un historial de cada modificación de saldo.

BEGIN;

CREATE TABLE treasury_bank_accounts (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name TEXT NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 80),
  balance NUMERIC(18, 0) NOT NULL DEFAULT 0 CHECK (balance >= 0),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX treasury_bank_accounts_active_name_unique
  ON treasury_bank_accounts (lower(btrim(name)))
  WHERE is_active = TRUE;

CREATE TABLE treasury_routes (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name TEXT NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 80),
  system_cash NUMERIC(18, 0) NOT NULL DEFAULT 0 CHECK (system_cash >= 0),
  physical_cash NUMERIC(18, 0) NOT NULL DEFAULT 0 CHECK (physical_cash >= 0),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX treasury_routes_active_name_unique
  ON treasury_routes (lower(btrim(name)))
  WHERE is_active = TRUE;

CREATE TABLE treasury_change_log (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  entity_type TEXT NOT NULL CHECK (entity_type IN ('bank_account', 'route')),
  entity_id BIGINT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('created', 'updated', 'archived')),
  previous_values JSONB,
  next_values JSONB NOT NULL,
  changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX treasury_change_log_entity_changed_idx
  ON treasury_change_log (entity_type, entity_id, changed_at DESC);

ALTER TABLE treasury_bank_accounts OWNER TO micaja_app;
ALTER TABLE treasury_routes OWNER TO micaja_app;
ALTER TABLE treasury_change_log OWNER TO micaja_app;

ALTER SEQUENCE treasury_bank_accounts_id_seq OWNER TO micaja_app;
ALTER SEQUENCE treasury_routes_id_seq OWNER TO micaja_app;
ALTER SEQUENCE treasury_change_log_id_seq OWNER TO micaja_app;

GRANT SELECT, INSERT, UPDATE, DELETE ON treasury_bank_accounts, treasury_routes, treasury_change_log TO micaja_app;
GRANT USAGE, SELECT ON SEQUENCE treasury_bank_accounts_id_seq, treasury_routes_id_seq, treasury_change_log_id_seq TO micaja_app;

COMMIT;
