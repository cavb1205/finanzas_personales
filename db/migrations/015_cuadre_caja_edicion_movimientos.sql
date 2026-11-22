-- Permite corregir salidas y traslados manuales con control de concurrencia.

BEGIN;

ALTER TABLE treasury_cash_movements
  ADD COLUMN version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

COMMIT;
