-- Ocurrencias reales de las plantillas recurrentes. Impide registrar dos veces el mismo compromiso.
BEGIN;

CREATE TABLE IF NOT EXISTS cash_recurring_rule_occurrences (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  recurring_rule_id BIGINT NOT NULL REFERENCES cash_recurring_rules(id) ON DELETE CASCADE,
  occurrence_on DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'paid' CHECK (status IN ('paid')),
  transaction_id BIGINT REFERENCES cash_transactions(id) ON DELETE SET NULL,
  completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (recurring_rule_id, occurrence_on)
);

CREATE INDEX IF NOT EXISTS cash_recurring_occurrences_date_idx
  ON cash_recurring_rule_occurrences (occurrence_on, recurring_rule_id);

ALTER TABLE cash_recurring_rule_occurrences OWNER TO micaja_app;
ALTER SEQUENCE cash_recurring_rule_occurrences_id_seq OWNER TO micaja_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON cash_recurring_rule_occurrences TO micaja_app;
GRANT USAGE, SELECT ON SEQUENCE cash_recurring_rule_occurrences_id_seq TO micaja_app;

COMMIT;
