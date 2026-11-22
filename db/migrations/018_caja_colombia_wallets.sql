-- Caja Colombia: saldos reales separados entre cuenta bancaria y efectivo.
-- El saldo inicial representa una fotografía de corte y no reemplaza el historial.

BEGIN;

CREATE TABLE IF NOT EXISTS cash_wallets (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  account_id BIGINT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  slug TEXT NOT NULL CHECK (char_length(btrim(slug)) BETWEEN 1 AND 40),
  name TEXT NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 80),
  wallet_type TEXT NOT NULL CHECK (wallet_type IN ('bank', 'cash')),
  opening_balance NUMERIC(18, 0) NOT NULL DEFAULT 0 CHECK (opening_balance >= 0),
  opening_on DATE NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (account_id, slug)
);

CREATE UNIQUE INDEX IF NOT EXISTS cash_wallets_active_type_unique
  ON cash_wallets (account_id, wallet_type)
  WHERE is_active = TRUE;

CREATE INDEX IF NOT EXISTS cash_wallets_account_idx
  ON cash_wallets (account_id, is_active, wallet_type);

ALTER TABLE cash_transactions
  ADD COLUMN IF NOT EXISTS wallet_id BIGINT REFERENCES cash_wallets(id) ON DELETE RESTRICT;

CREATE INDEX IF NOT EXISTS cash_transactions_wallet_date_idx
  ON cash_transactions (wallet_id, occurred_on DESC, id DESC)
  WHERE wallet_id IS NOT NULL;

INSERT INTO cash_wallets
  (account_id, slug, name, wallet_type, opening_balance, opening_on)
SELECT account.id, seed.slug, seed.name, seed.wallet_type, seed.opening_balance, DATE '2026-08-10'
FROM accounts AS account
CROSS JOIN (
  VALUES
    ('bank', 'Cuenta bancaria', 'bank', 849000::NUMERIC),
    ('cash', 'Efectivo', 'cash', 0::NUMERIC)
) AS seed(slug, name, wallet_type, opening_balance)
WHERE account.slug = 'caja-colombia'
ON CONFLICT (account_id, slug) DO NOTHING;

INSERT INTO cash_categories
  (country_code, slug, name, entry_kind, group_name, money_scope, sort_order)
VALUES
  ('CO', 'loan-payment-received', 'Abono de préstamo recibido', 'income', 'Préstamos', 'personal', 10),
  ('CO', 'remittance-received', 'Remesa recibida', 'income', 'Transferencias', 'personal', 20),
  ('CO', 'other-income', 'Otros ingresos', 'income', 'Ingresos', 'personal', 99),
  ('CO', 'loan-disbursed', 'Préstamo entregado', 'expense', 'Préstamos', 'personal', 110),
  ('CO', 'remittance-sent', 'Remesa enviada', 'expense', 'Transferencias', 'personal', 120),
  ('CO', 'personal-expense', 'Gasto personal', 'expense', 'Gastos', 'personal', 130),
  ('CO', 'work-expense', 'Gasto de trabajo', 'expense', 'Gastos', 'work', 140),
  ('CO', 'cash-adjustment-out', 'Ajuste de saldo (salida)', 'expense', 'Ajustes', 'shared', 190),
  ('CO', 'other-expense', 'Otros egresos', 'expense', 'Gastos', 'personal', 199)
ON CONFLICT (country_code, slug) DO UPDATE
SET
  name = EXCLUDED.name,
  entry_kind = EXCLUDED.entry_kind,
  group_name = EXCLUDED.group_name,
  money_scope = EXCLUDED.money_scope,
  sort_order = EXCLUDED.sort_order,
  is_active = TRUE,
  updated_at = NOW();

ALTER TABLE cash_wallets OWNER TO micaja_app;
ALTER SEQUENCE cash_wallets_id_seq OWNER TO micaja_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON cash_wallets TO micaja_app;
GRANT USAGE, SELECT ON SEQUENCE cash_wallets_id_seq TO micaja_app;

COMMIT;
