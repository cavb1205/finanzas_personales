-- La caja de sistema representa una posición contable de ruta; puede ser negativa.
-- El efectivo físico y los saldos bancarios se mantienen no negativos.

BEGIN;

ALTER TABLE treasury_routes
  DROP CONSTRAINT IF EXISTS treasury_routes_system_cash_check;

COMMIT;
