-- MiCaja: núcleo financiero inicial.
-- Esta migración se ejecuta únicamente sobre la base de datos "micaja".

BEGIN;

CREATE TABLE accounts (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  country_code CHAR(2) NOT NULL,
  currency_code CHAR(3) NOT NULL,
  scope TEXT NOT NULL CHECK (scope IN ('personal', 'business')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE cash_transactions (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  account_id BIGINT NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
  occurred_on DATE NOT NULL,
  flow_type TEXT NOT NULL CHECK (flow_type IN ('income', 'expense')),
  category TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  amount NUMERIC(18, 2) NOT NULL CHECK (amount > 0),
  source_system TEXT,
  source_reference TEXT,
  source_row_index INTEGER CHECK (source_row_index > 0),
  source_entry_type TEXT CHECK (source_entry_type IN ('income', 'expense')),
  source_fingerprint TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT cash_transactions_source_reference_check CHECK (
    (source_system IS NULL AND source_reference IS NULL AND source_row_index IS NULL)
    OR (source_system IS NOT NULL AND source_reference IS NOT NULL AND source_row_index IS NOT NULL)
  )
);

CREATE UNIQUE INDEX cash_transactions_source_entry_unique
  ON cash_transactions (source_system, source_reference, source_row_index, source_entry_type)
  WHERE source_system IS NOT NULL;

CREATE INDEX cash_transactions_account_date_idx
  ON cash_transactions (account_id, occurred_on DESC, id DESC);

CREATE INDEX cash_transactions_category_idx
  ON cash_transactions (account_id, category);

CREATE TABLE import_runs (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  source_system TEXT NOT NULL,
  source_reference TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('running', 'completed', 'failed')),
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  rows_read INTEGER NOT NULL DEFAULT 0 CHECK (rows_read >= 0),
  rows_inserted INTEGER NOT NULL DEFAULT 0 CHECK (rows_inserted >= 0),
  error_message TEXT
);

INSERT INTO accounts (slug, name, country_code, currency_code, scope)
VALUES
  ('caja-chile', 'Caja Chile', 'CL', 'CLP', 'personal'),
  ('caja-colombia', 'Caja Colombia', 'CO', 'COP', 'personal');

COMMIT;
