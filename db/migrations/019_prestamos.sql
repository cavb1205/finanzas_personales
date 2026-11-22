-- MiCaja: préstamos familiares en Colombia.
-- Fuente operativa independiente de Caja Colombia; la vinculación de caja se
-- incorporará explícitamente para evitar doble registro.

BEGIN;

CREATE TABLE IF NOT EXISTS loan_parties (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name TEXT NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 100),
  country_code CHAR(2) NOT NULL DEFAULT 'CO' CHECK (country_code = 'CO'),
  currency_code CHAR(3) NOT NULL DEFAULT 'COP' CHECK (currency_code = 'COP'),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS loan_parties_country_name_unique
  ON loan_parties (country_code, lower(btrim(name)));

CREATE TABLE IF NOT EXISTS loan_accounts (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  party_id BIGINT NOT NULL REFERENCES loan_parties(id) ON DELETE RESTRICT,
  direction TEXT NOT NULL CHECK (direction IN ('receivable', 'payable')),
  currency_code CHAR(3) NOT NULL DEFAULT 'COP' CHECK (currency_code = 'COP'),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (party_id, direction, currency_code)
);

CREATE TABLE IF NOT EXISTS loan_entries (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  loan_account_id BIGINT NOT NULL REFERENCES loan_accounts(id) ON DELETE RESTRICT,
  occurred_on DATE NOT NULL,
  entry_type TEXT NOT NULL CHECK (entry_type IN ('loan', 'payment')),
  amount NUMERIC(18, 0) NOT NULL CHECK (amount > 0),
  notes TEXT NOT NULL DEFAULT '',
  source_system TEXT,
  source_reference TEXT,
  source_row_index INTEGER CHECK (source_row_index > 0),
  source_fingerprint TEXT,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT loan_entries_source_reference_check CHECK (
    (source_system IS NULL AND source_reference IS NULL AND source_row_index IS NULL)
    OR (source_system IS NOT NULL AND source_reference IS NOT NULL AND source_row_index IS NOT NULL)
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS loan_entries_source_unique
  ON loan_entries (source_system, source_reference, source_row_index)
  WHERE source_system IS NOT NULL;

CREATE INDEX IF NOT EXISTS loan_accounts_party_idx
  ON loan_accounts (party_id, direction, is_active);

CREATE INDEX IF NOT EXISTS loan_entries_account_date_idx
  ON loan_entries (loan_account_id, occurred_on DESC, id DESC);

ALTER TABLE loan_parties OWNER TO micaja_app;
ALTER TABLE loan_accounts OWNER TO micaja_app;
ALTER TABLE loan_entries OWNER TO micaja_app;

ALTER SEQUENCE loan_parties_id_seq OWNER TO micaja_app;
ALTER SEQUENCE loan_accounts_id_seq OWNER TO micaja_app;
ALTER SEQUENCE loan_entries_id_seq OWNER TO micaja_app;

GRANT SELECT, INSERT, UPDATE, DELETE ON loan_parties, loan_accounts, loan_entries TO micaja_app;
GRANT USAGE, SELECT ON SEQUENCE loan_parties_id_seq, loan_accounts_id_seq, loan_entries_id_seq TO micaja_app;

COMMIT;
