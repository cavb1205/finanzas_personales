-- Portafolio: libro independiente de operaciones en USD.
-- No modifica Caja Chile ni Cuadre de Caja.

BEGIN;

CREATE TABLE portfolio_brokers (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name TEXT NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 80),
  currency_code CHAR(3) NOT NULL DEFAULT 'USD' CHECK (currency_code = 'USD'),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX portfolio_brokers_active_name_unique
  ON portfolio_brokers (lower(btrim(name)))
  WHERE is_active = TRUE;

CREATE TABLE portfolio_assets (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  symbol TEXT NOT NULL CHECK (symbol = upper(btrim(symbol)) AND char_length(symbol) BETWEEN 1 AND 20),
  market_symbol TEXT NOT NULL CHECK (char_length(btrim(market_symbol)) BETWEEN 1 AND 30),
  name TEXT NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 120),
  asset_type TEXT NOT NULL CHECK (asset_type IN ('stock', 'etf', 'crypto', 'fund', 'other')),
  quote_currency CHAR(3) NOT NULL DEFAULT 'USD' CHECK (quote_currency = 'USD'),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX portfolio_assets_symbol_unique
  ON portfolio_assets (symbol);

CREATE TABLE portfolio_operations (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  broker_id BIGINT NOT NULL REFERENCES portfolio_brokers(id) ON DELETE RESTRICT,
  asset_id BIGINT NOT NULL REFERENCES portfolio_assets(id) ON DELETE RESTRICT,
  occurred_on DATE NOT NULL,
  operation_type TEXT NOT NULL CHECK (operation_type IN ('buy', 'sell', 'dividend', 'fee')),
  quantity NUMERIC(24, 10) NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  unit_price NUMERIC(18, 6),
  gross_amount NUMERIC(18, 2) NOT NULL CHECK (gross_amount >= 0),
  fee_amount NUMERIC(18, 2) NOT NULL DEFAULT 0 CHECK (fee_amount >= 0),
  notes TEXT NOT NULL DEFAULT '' CHECK (char_length(notes) <= 300),
  source_system TEXT,
  source_reference TEXT,
  source_row_index INTEGER CHECK (source_row_index > 0),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (
    (operation_type IN ('buy', 'sell') AND quantity > 0 AND unit_price IS NOT NULL AND unit_price > 0)
    OR (operation_type IN ('dividend', 'fee') AND quantity = 0 AND unit_price IS NULL)
  ),
  CHECK (
    (source_system IS NULL AND source_reference IS NULL AND source_row_index IS NULL)
    OR (source_system IS NOT NULL AND source_reference IS NOT NULL AND source_row_index IS NOT NULL)
  )
);

CREATE UNIQUE INDEX portfolio_operations_source_unique
  ON portfolio_operations (source_system, source_reference, source_row_index)
  WHERE source_system IS NOT NULL;

CREATE INDEX portfolio_operations_asset_date_idx
  ON portfolio_operations (asset_id, occurred_on DESC, id DESC);
CREATE INDEX portfolio_operations_broker_date_idx
  ON portfolio_operations (broker_id, occurred_on DESC, id DESC);

INSERT INTO portfolio_brokers (name)
VALUES ('Sin especificar');

ALTER TABLE portfolio_brokers OWNER TO micaja_app;
ALTER TABLE portfolio_assets OWNER TO micaja_app;
ALTER TABLE portfolio_operations OWNER TO micaja_app;
ALTER SEQUENCE portfolio_brokers_id_seq OWNER TO micaja_app;
ALTER SEQUENCE portfolio_assets_id_seq OWNER TO micaja_app;
ALTER SEQUENCE portfolio_operations_id_seq OWNER TO micaja_app;

GRANT SELECT, INSERT, UPDATE, DELETE ON portfolio_brokers, portfolio_assets, portfolio_operations TO micaja_app;
GRANT USAGE, SELECT ON SEQUENCE portfolio_brokers_id_seq, portfolio_assets_id_seq, portfolio_operations_id_seq TO micaja_app;

COMMIT;
