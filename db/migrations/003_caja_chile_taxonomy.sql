-- Caja Chile: base para clasificar el uso real del dinero.
-- Es aditiva y conserva los movimientos históricos sin reinterpretarlos.

BEGIN;

CREATE TABLE IF NOT EXISTS cash_categories (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  country_code CHAR(2) NOT NULL,
  slug TEXT NOT NULL,
  name TEXT NOT NULL,
  entry_kind TEXT NOT NULL CHECK (entry_kind IN ('income', 'expense')),
  group_name TEXT NOT NULL,
  money_scope TEXT NOT NULL DEFAULT 'shared'
    CHECK (money_scope IN ('personal', 'work', 'shared')),
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (country_code, slug)
);

CREATE INDEX IF NOT EXISTS cash_categories_country_kind_idx
  ON cash_categories (country_code, entry_kind, is_active, sort_order);

ALTER TABLE cash_transactions
  ADD COLUMN IF NOT EXISTS movement_kind TEXT,
  ADD COLUMN IF NOT EXISTS category_id BIGINT REFERENCES cash_categories(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS money_scope TEXT NOT NULL DEFAULT 'personal'
    CHECK (money_scope IN ('personal', 'work', 'shared')),
  ADD COLUMN IF NOT EXISTS merchant TEXT,
  ADD COLUMN IF NOT EXISTS notes TEXT,
  ADD COLUMN IF NOT EXISTS is_recurring BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS needs_category_review BOOLEAN NOT NULL DEFAULT TRUE;

-- El histórico sólo distingue ingreso/gasto. Conservamos esa información y
-- dejamos category_id vacío para revisarlo sin inventar categorías.
UPDATE cash_transactions
SET movement_kind = flow_type
WHERE movement_kind IS NULL;

ALTER TABLE cash_transactions
  ALTER COLUMN movement_kind SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'cash_transactions_movement_kind_check'
  ) THEN
    ALTER TABLE cash_transactions
      ADD CONSTRAINT cash_transactions_movement_kind_check
      CHECK (movement_kind IN ('income', 'expense', 'transfer', 'adjustment'));
  END IF;
END $$;

-- Mantiene la compatibilidad mientras la interfaz antigua siga escribiendo
-- únicamente flow_type. La nueva interfaz podrá proporcionar movement_kind.
CREATE OR REPLACE FUNCTION set_cash_transaction_movement_kind()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.movement_kind IS NULL THEN
    NEW.movement_kind := NEW.flow_type;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS cash_transactions_set_movement_kind ON cash_transactions;
CREATE TRIGGER cash_transactions_set_movement_kind
  BEFORE INSERT OR UPDATE OF flow_type, movement_kind ON cash_transactions
  FOR EACH ROW EXECUTE FUNCTION set_cash_transaction_movement_kind();

INSERT INTO cash_categories
  (country_code, slug, name, entry_kind, group_name, money_scope, sort_order)
VALUES
  ('CL', 'salary', 'Sueldo', 'income', 'Ingresos', 'personal', 10),
  ('CL', 'fees-clients', 'Honorarios y clientes', 'income', 'Ingresos', 'work', 20),
  ('CL', 'sales', 'Ventas', 'income', 'Ingresos', 'shared', 30),
  ('CL', 'refunds', 'Reembolsos y devoluciones', 'income', 'Ingresos', 'shared', 40),
  ('CL', 'investment-income', 'Dividendos e intereses', 'income', 'Ingresos', 'shared', 50),
  ('CL', 'other-income', 'Otros ingresos', 'income', 'Ingresos', 'shared', 99),
  ('CL', 'housing', 'Vivienda', 'expense', 'Necesidades', 'personal', 110),
  ('CL', 'utilities', 'Servicios del hogar', 'expense', 'Necesidades', 'personal', 120),
  ('CL', 'groceries', 'Supermercado', 'expense', 'Necesidades', 'personal', 130),
  ('CL', 'dining', 'Restaurantes y delivery', 'expense', 'Estilo de vida', 'personal', 140),
  ('CL', 'transport', 'Transporte', 'expense', 'Necesidades', 'personal', 150),
  ('CL', 'vehicle', 'Auto y mantenimiento', 'expense', 'Necesidades', 'personal', 160),
  ('CL', 'health', 'Salud y cuidado personal', 'expense', 'Necesidades', 'personal', 170),
  ('CL', 'education', 'Educación', 'expense', 'Crecimiento', 'shared', 180),
  ('CL', 'technology', 'Tecnología y suscripciones', 'expense', 'Estilo de vida', 'shared', 190),
  ('CL', 'home-personal', 'Hogar y compras personales', 'expense', 'Estilo de vida', 'personal', 200),
  ('CL', 'entertainment', 'Ocio y entretenimiento', 'expense', 'Estilo de vida', 'personal', 210),
  ('CL', 'travel', 'Viajes', 'expense', 'Estilo de vida', 'personal', 220),
  ('CL', 'work-expense', 'Gasto de trabajo', 'expense', 'Trabajo', 'work', 230),
  ('CL', 'debt-fees', 'Intereses y comisiones', 'expense', 'Obligaciones', 'shared', 240),
  ('CL', 'taxes', 'Impuestos y trámites', 'expense', 'Obligaciones', 'shared', 250),
  ('CL', 'gifts', 'Regalos y donaciones', 'expense', 'Estilo de vida', 'shared', 260),
  ('CL', 'other-expense', 'Otros gastos', 'expense', 'Otros', 'shared', 999)
ON CONFLICT (country_code, slug) DO UPDATE
SET
  name = EXCLUDED.name,
  entry_kind = EXCLUDED.entry_kind,
  group_name = EXCLUDED.group_name,
  money_scope = EXCLUDED.money_scope,
  sort_order = EXCLUDED.sort_order,
  is_active = TRUE,
  updated_at = NOW();

COMMIT;
