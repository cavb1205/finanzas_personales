-- Busetas: fuente operativa en PostgreSQL desde el 01/08/2026.
-- El histórico anterior permanece en Google Sheets como consulta/respaldo.

BEGIN;

CREATE TABLE buseta_vehicles (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code TEXT NOT NULL CHECK (char_length(btrim(code)) BETWEEN 1 AND 30),
  name TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX buseta_vehicles_code_unique
  ON buseta_vehicles (lower(btrim(code)));

CREATE TABLE buseta_routes (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code TEXT NOT NULL CHECK (char_length(btrim(code)) BETWEEN 1 AND 40),
  name TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX buseta_routes_code_unique
  ON buseta_routes (lower(btrim(code)));

CREATE TABLE buseta_entries (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  entry_type TEXT NOT NULL DEFAULT 'trip'
    CHECK (entry_type IN ('trip', 'expense', 'adjustment')),
  occurred_on DATE NOT NULL,
  vehicle_id BIGINT REFERENCES buseta_vehicles(id) ON DELETE RESTRICT,
  route_id BIGINT REFERENCES buseta_routes(id) ON DELETE RESTRICT,
  expense_category TEXT
    CHECK (expense_category IS NULL OR expense_category IN ('acpm', 'basico', 'varios', 'montaje_llanta', 'otros', 'sueldo', 'parqueadero', 'rodamiento')),
  reported_passengers INTEGER CHECK (reported_passengers IS NULL OR reported_passengers >= 0),
  calculated_passengers INTEGER CHECK (calculated_passengers IS NULL OR calculated_passengers >= 0),
  register_departure INTEGER CHECK (register_departure IS NULL OR register_departure >= 0),
  register_arrival INTEGER CHECK (register_arrival IS NULL OR register_arrival >= 0),
  fare_amount NUMERIC(18, 2) NOT NULL DEFAULT 0 CHECK (fare_amount >= 0),
  gross_amount NUMERIC(18, 2) NOT NULL DEFAULT 0 CHECK (gross_amount >= 0),
  acpm_amount NUMERIC(18, 2) NOT NULL DEFAULT 0 CHECK (acpm_amount >= 0),
  basico_amount NUMERIC(18, 2) NOT NULL DEFAULT 0 CHECK (basico_amount >= 0),
  varios_amount NUMERIC(18, 2) NOT NULL DEFAULT 0 CHECK (varios_amount >= 0),
  montaje_llanta_amount NUMERIC(18, 2) NOT NULL DEFAULT 0 CHECK (montaje_llanta_amount >= 0),
  otros_amount NUMERIC(18, 2) NOT NULL DEFAULT 0 CHECK (otros_amount >= 0),
  total_expenses NUMERIC(18, 2) GENERATED ALWAYS AS (
    acpm_amount + basico_amount + varios_amount + montaje_llanta_amount + otros_amount
  ) STORED,
  net_amount NUMERIC(18, 2) GENERATED ALWAYS AS (
    gross_amount - (acpm_amount + basico_amount + varios_amount + montaje_llanta_amount + otros_amount)
  ) STORED,
  status TEXT NOT NULL DEFAULT 'pending_review'
    CHECK (status IN ('confirmed', 'pending_review', 'rejected')),
  confidence TEXT
    CHECK (confidence IS NULL OR confidence IN ('high', 'medium', 'low')),
  notes TEXT NOT NULL DEFAULT '' CHECK (char_length(notes) <= 500),
  source_system TEXT NOT NULL DEFAULT 'manual'
    CHECK (source_system IN ('manual', 'whatsapp', 'google_sheets')),
  source_event_id TEXT,
  source_row_index INTEGER CHECK (source_row_index IS NULL OR source_row_index > 0),
  raw_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (entry_type = 'trip' OR gross_amount = 0),
  CHECK (entry_type = 'trip' OR expense_category IS NOT NULL),
  CHECK (source_system <> 'whatsapp' OR source_event_id IS NOT NULL)
);

CREATE UNIQUE INDEX buseta_entries_whatsapp_event_unique
  ON buseta_entries (source_system, source_event_id)
  WHERE source_system = 'whatsapp' AND source_event_id IS NOT NULL;

CREATE UNIQUE INDEX buseta_entries_sheet_row_unique
  ON buseta_entries (source_system, source_row_index)
  WHERE source_system = 'google_sheets' AND source_row_index IS NOT NULL;

CREATE INDEX buseta_entries_date_idx
  ON buseta_entries (occurred_on DESC, id DESC);
CREATE INDEX buseta_entries_status_date_idx
  ON buseta_entries (status, occurred_on DESC, id DESC);
CREATE INDEX buseta_entries_vehicle_date_idx
  ON buseta_entries (vehicle_id, occurred_on DESC, id DESC);

ALTER TABLE buseta_vehicles OWNER TO micaja_app;
ALTER TABLE buseta_routes OWNER TO micaja_app;
ALTER TABLE buseta_entries OWNER TO micaja_app;
ALTER SEQUENCE buseta_vehicles_id_seq OWNER TO micaja_app;
ALTER SEQUENCE buseta_routes_id_seq OWNER TO micaja_app;
ALTER SEQUENCE buseta_entries_id_seq OWNER TO micaja_app;

GRANT SELECT, INSERT, UPDATE, DELETE ON buseta_vehicles, buseta_routes, buseta_entries TO micaja_app;
GRANT USAGE, SELECT ON SEQUENCE buseta_vehicles_id_seq, buseta_routes_id_seq, buseta_entries_id_seq TO micaja_app;

COMMIT;
