-- Presupuestos mensuales por categoría para Caja Chile.
-- Los montos son límites base reutilizables; no modifica movimientos existentes.

BEGIN;

CREATE TABLE IF NOT EXISTS cash_category_budgets (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  account_id BIGINT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  category_id BIGINT NOT NULL REFERENCES cash_categories(id) ON DELETE RESTRICT,
  monthly_limit NUMERIC(14, 2) NOT NULL CHECK (monthly_limit > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (account_id, category_id)
);

CREATE INDEX IF NOT EXISTS cash_category_budgets_account_idx
  ON cash_category_budgets (account_id);

ALTER TABLE cash_category_budgets OWNER TO micaja_app;
ALTER SEQUENCE cash_category_budgets_id_seq OWNER TO micaja_app;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE cash_category_budgets TO micaja_app;
GRANT USAGE, SELECT ON SEQUENCE cash_category_budgets_id_seq TO micaja_app;

COMMIT;
