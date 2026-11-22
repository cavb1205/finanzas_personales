-- Plantillas mensuales: planifican movimientos sin crear transacciones reales.
BEGIN;
CREATE TABLE IF NOT EXISTS cash_recurring_rules (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  account_id BIGINT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  category_id BIGINT NOT NULL REFERENCES cash_categories(id) ON DELETE RESTRICT,
  movement_kind TEXT NOT NULL CHECK (movement_kind IN ('income', 'expense')),
  money_scope TEXT NOT NULL CHECK (money_scope IN ('personal', 'work', 'shared')),
  description TEXT NOT NULL,
  amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  day_of_month SMALLINT NOT NULL CHECK (day_of_month BETWEEN 1 AND 28),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS cash_recurring_rules_account_active_idx ON cash_recurring_rules (account_id, is_active, day_of_month);
ALTER TABLE cash_recurring_rules OWNER TO micaja_app;
ALTER SEQUENCE cash_recurring_rules_id_seq OWNER TO micaja_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON cash_recurring_rules TO micaja_app;
GRANT USAGE, SELECT ON SEQUENCE cash_recurring_rules_id_seq TO micaja_app;
COMMIT;
