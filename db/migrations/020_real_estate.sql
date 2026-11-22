-- Inversión inmobiliaria: plan de pagos, pagos reales, hitos y documentos.
-- El proyecto se mantiene separado de Portafolio y de Caja Colombia, salvo
-- cuando un pago real se vincula explícitamente a una billetera COP.

BEGIN;

CREATE TABLE IF NOT EXISTS real_estate_projects (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE CHECK (char_length(btrim(slug)) BETWEEN 1 AND 80),
  name TEXT NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 120),
  country_code CHAR(2) NOT NULL DEFAULT 'CO',
  currency_code CHAR(3) NOT NULL DEFAULT 'COP',
  city TEXT NOT NULL DEFAULT '',
  tower TEXT NOT NULL DEFAULT '',
  unit TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'reserved'
    CHECK (status IN ('reserved', 'under_construction', 'ready_for_deed', 'delivered', 'cancelled')),
  area_architectural NUMERIC(10, 2),
  area_private NUMERIC(10, 2),
  estimated_total_price NUMERIC(18, 0) NOT NULL CHECK (estimated_total_price > 0),
  initial_target NUMERIC(18, 0) NOT NULL CHECK (initial_target > 0),
  separation_amount NUMERIC(18, 0) NOT NULL DEFAULT 0 CHECK (separation_amount >= 0),
  mortgage_estimate NUMERIC(18, 0) NOT NULL DEFAULT 0 CHECK (mortgage_estimate >= 0),
  initial_percentage NUMERIC(6, 3) NOT NULL DEFAULT 0 CHECK (initial_percentage >= 0 AND initial_percentage <= 100),
  ownership_percentage NUMERIC(6, 3) NOT NULL DEFAULT 100 CHECK (ownership_percentage > 0 AND ownership_percentage <= 100),
  developer TEXT NOT NULL DEFAULT '',
  fiduciary TEXT NOT NULL DEFAULT '',
  reserved_on DATE,
  contract_signed_on DATE,
  estimated_deed_on DATE,
  estimated_delivery_on DATE,
  notes TEXT NOT NULL DEFAULT '' CHECK (char_length(notes) <= 2000),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS real_estate_installments (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  project_id BIGINT NOT NULL REFERENCES real_estate_projects(id) ON DELETE CASCADE,
  installment_number INTEGER NOT NULL CHECK (installment_number >= 0),
  label TEXT NOT NULL CHECK (char_length(btrim(label)) BETWEEN 1 AND 80),
  installment_type TEXT NOT NULL CHECK (installment_type IN ('separation', 'down_payment', 'other')),
  due_on DATE NOT NULL,
  scheduled_amount NUMERIC(18, 0) NOT NULL CHECK (scheduled_amount > 0),
  is_cancelled BOOLEAN NOT NULL DEFAULT FALSE,
  notes TEXT NOT NULL DEFAULT '' CHECK (char_length(notes) <= 500),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (project_id, installment_number)
);

CREATE INDEX IF NOT EXISTS real_estate_installments_due_idx
  ON real_estate_installments (project_id, due_on, installment_number);

CREATE TABLE IF NOT EXISTS real_estate_payments (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  project_id BIGINT NOT NULL REFERENCES real_estate_projects(id) ON DELETE RESTRICT,
  installment_id BIGINT NOT NULL REFERENCES real_estate_installments(id) ON DELETE RESTRICT,
  paid_on DATE NOT NULL,
  amount NUMERIC(18, 0) NOT NULL CHECK (amount > 0),
  payment_method TEXT NOT NULL DEFAULT 'other'
    CHECK (payment_method IN ('pse', 'transfer', 'cash', 'other')),
  wallet_id BIGINT REFERENCES cash_wallets(id) ON DELETE RESTRICT,
  affects_cash BOOLEAN NOT NULL DEFAULT FALSE,
  reference TEXT NOT NULL DEFAULT '' CHECK (char_length(reference) <= 120),
  notes TEXT NOT NULL DEFAULT '' CHECK (char_length(notes) <= 500),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK ((affects_cash = TRUE AND wallet_id IS NOT NULL) OR affects_cash = FALSE)
);

CREATE INDEX IF NOT EXISTS real_estate_payments_project_date_idx
  ON real_estate_payments (project_id, paid_on DESC, id DESC);
CREATE INDEX IF NOT EXISTS real_estate_payments_installment_idx
  ON real_estate_payments (installment_id, paid_on DESC, id DESC);

ALTER TABLE cash_transactions
  ADD COLUMN IF NOT EXISTS real_estate_payment_id BIGINT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'cash_transactions_real_estate_payment_fk'
  ) THEN
    ALTER TABLE cash_transactions
      ADD CONSTRAINT cash_transactions_real_estate_payment_fk
      FOREIGN KEY (real_estate_payment_id) REFERENCES real_estate_payments(id) ON DELETE SET NULL;
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS cash_transactions_real_estate_payment_unique
  ON cash_transactions (real_estate_payment_id)
  WHERE real_estate_payment_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS real_estate_milestones (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  project_id BIGINT NOT NULL REFERENCES real_estate_projects(id) ON DELETE CASCADE,
  milestone_key TEXT NOT NULL CHECK (char_length(btrim(milestone_key)) BETWEEN 1 AND 60),
  label TEXT NOT NULL CHECK (char_length(btrim(label)) BETWEEN 1 AND 120),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed')),
  occurred_on DATE,
  sort_order INTEGER NOT NULL DEFAULT 0 CHECK (sort_order >= 0),
  notes TEXT NOT NULL DEFAULT '' CHECK (char_length(notes) <= 500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (project_id, milestone_key)
);

CREATE TABLE IF NOT EXISTS real_estate_documents (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  project_id BIGINT NOT NULL REFERENCES real_estate_projects(id) ON DELETE CASCADE,
  document_type TEXT NOT NULL CHECK (document_type IN ('plan', 'receipt', 'contract', 'other')),
  name TEXT NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 160),
  issued_on DATE,
  source_url TEXT,
  notes TEXT NOT NULL DEFAULT '' CHECK (char_length(notes) <= 500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (project_id, document_type, name)
);

ALTER TABLE real_estate_projects OWNER TO micaja_app;
ALTER TABLE real_estate_installments OWNER TO micaja_app;
ALTER TABLE real_estate_payments OWNER TO micaja_app;
ALTER TABLE real_estate_milestones OWNER TO micaja_app;
ALTER TABLE real_estate_documents OWNER TO micaja_app;
ALTER SEQUENCE real_estate_projects_id_seq OWNER TO micaja_app;
ALTER SEQUENCE real_estate_installments_id_seq OWNER TO micaja_app;
ALTER SEQUENCE real_estate_payments_id_seq OWNER TO micaja_app;
ALTER SEQUENCE real_estate_milestones_id_seq OWNER TO micaja_app;
ALTER SEQUENCE real_estate_documents_id_seq OWNER TO micaja_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON real_estate_projects, real_estate_installments,
  real_estate_payments, real_estate_milestones, real_estate_documents TO micaja_app;
GRANT USAGE, SELECT ON SEQUENCE real_estate_projects_id_seq, real_estate_installments_id_seq,
  real_estate_payments_id_seq, real_estate_milestones_id_seq, real_estate_documents_id_seq TO micaja_app;
GRANT UPDATE (real_estate_payment_id) ON cash_transactions TO micaja_app;

DO $$
DECLARE
  v_project_id BIGINT;
  v_separation_id BIGINT;
BEGIN
  INSERT INTO real_estate_projects
    (slug, name, city, tower, unit, status, area_architectural, area_private,
     estimated_total_price, initial_target, separation_amount, mortgage_estimate,
     initial_percentage, ownership_percentage, developer, fiduciary, reserved_on,
     contract_signed_on, notes)
  VALUES
    ('fortezza-living-t3-1603', 'Fortezza Living', 'Ibagué', 'Torre 3', '1603-3',
     'reserved', 60.44, 53.97, 314448750, 102000000, 3000000, 212448750,
     32.44, 100, 'Proyectamos y Edificamos S.A.S.', 'Fiduciaria Davivienda S.A.',
     DATE '2026-07-02', DATE '2026-07-02',
     'Plan vigente confirmado el 11/08/2026: cuota inicial de $102.000.000, separación de $3.000.000 y 33 cuotas mensuales de $3.000.000. El precio del contrato firmado se conserva como antecedente documental y no gobierna este calendario.')
  ON CONFLICT (slug) DO UPDATE SET
    name = EXCLUDED.name,
    city = EXCLUDED.city,
    tower = EXCLUDED.tower,
    unit = EXCLUDED.unit,
    estimated_total_price = EXCLUDED.estimated_total_price,
    initial_target = EXCLUDED.initial_target,
    separation_amount = EXCLUDED.separation_amount,
    mortgage_estimate = EXCLUDED.mortgage_estimate,
    initial_percentage = EXCLUDED.initial_percentage,
    updated_at = NOW()
  RETURNING id INTO v_project_id;

  IF v_project_id IS NULL THEN
    SELECT id INTO v_project_id FROM real_estate_projects WHERE slug = 'fortezza-living-t3-1603';
  END IF;

  INSERT INTO real_estate_installments
    (project_id, installment_number, label, installment_type, due_on, scheduled_amount, notes)
  VALUES
    (v_project_id, 0, 'Separación', 'separation', DATE '2026-07-02', 3000000, 'Pago PSE confirmado; histórico anterior al corte de Caja Colombia.')
  ON CONFLICT (project_id, installment_number) DO NOTHING;

  INSERT INTO real_estate_installments
    (project_id, installment_number, label, installment_type, due_on, scheduled_amount)
  SELECT v_project_id, series, 'Cuota ' || series, 'down_payment',
         (DATE '2026-08-15' + ((series - 1) * INTERVAL '1 month'))::DATE, 3000000
  FROM generate_series(1, 33) AS series
  ON CONFLICT (project_id, installment_number) DO NOTHING;

  SELECT id INTO v_separation_id
  FROM real_estate_installments
  WHERE real_estate_installments.project_id = v_project_id AND installment_number = 0;

  IF NOT EXISTS (
    SELECT 1 FROM real_estate_payments
    WHERE real_estate_payments.project_id = v_project_id AND reference = 'TR260702091028ehzeLx'
  ) THEN
    INSERT INTO real_estate_payments
      (project_id, installment_id, paid_on, amount, payment_method, affects_cash, reference, notes)
    VALUES
      (v_project_id, v_separation_id, DATE '2026-07-02', 3000000, 'pse', FALSE,
       'TR260702091028ehzeLx', 'Pago exitoso a Fondo de Inversión Colectiva Consolidar; comprobante recibido.')
    ;
  END IF;

  INSERT INTO real_estate_milestones (project_id, milestone_key, label, status, occurred_on, sort_order, notes)
  VALUES
    (v_project_id, 'reservation', 'Separación pagada', 'completed', DATE '2026-07-02', 10, 'Pago confirmado por comprobante bancario.'),
    (v_project_id, 'fiduciary', 'Encargo fiduciario', 'completed', DATE '2026-07-03', 20, 'Documento firmado disponible.'),
    (v_project_id, 'promise', 'Promesa de compraventa', 'pending', NULL, 30, 'Fecha pendiente según condiciones del proyecto.'),
    (v_project_id, 'credit', 'Aprobación de crédito hipotecario', 'pending', NULL, 40, 'Entidad financiera por definir.'),
    (v_project_id, 'deed', 'Escritura pública', 'pending', NULL, 50, 'La fecha se definirá en la promesa.'),
    (v_project_id, 'delivery', 'Entrega del inmueble', 'pending', NULL, 60, 'Sujeta al cronograma de obra y condiciones contractuales.')
  ON CONFLICT (project_id, milestone_key) DO NOTHING;

  INSERT INTO real_estate_documents (project_id, document_type, name, issued_on, notes)
  VALUES
    (v_project_id, 'plan', 'Plan de pagos vigente - 33 cuotas', DATE '2026-08-11', 'Plan confirmado como fuente operativa.'),
    (v_project_id, 'receipt', 'Comprobante de separación PSE', DATE '2026-07-02', 'Comprobante TR260702091028ehzeLx.'),
    (v_project_id, 'contract', 'Formulario de vinculación firmado', DATE '2026-07-02', 'El contrato contiene un precio anterior; se conserva como antecedente.')
  ON CONFLICT DO NOTHING;
END $$;

-- Categoría COP usada por pagos inmobiliarios vinculados a Caja Colombia.
INSERT INTO cash_categories
  (country_code, slug, name, entry_kind, group_name, money_scope, sort_order)
VALUES
  ('CO', 'real-estate-payment', 'Cuota de inmueble', 'expense', 'Inversión inmobiliaria', 'personal', 150)
ON CONFLICT (country_code, slug) DO UPDATE SET
  name = EXCLUDED.name,
  entry_kind = EXCLUDED.entry_kind,
  group_name = EXCLUDED.group_name,
  money_scope = EXCLUDED.money_scope,
  sort_order = EXCLUDED.sort_order,
  is_active = TRUE,
  updated_at = NOW();

COMMIT;
