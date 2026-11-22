-- Preserva decimales de operaciones cripto; no reconstruye importes ya redondeados.
BEGIN;
SET LOCAL lock_timeout = '5s';
ALTER TABLE portfolio_operations
  ALTER COLUMN gross_amount TYPE NUMERIC(24, 8),
  ALTER COLUMN fee_amount TYPE NUMERIC(24, 8);
COMMIT;
