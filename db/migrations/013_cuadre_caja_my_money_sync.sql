-- Vínculo de rutas con my-money-app y estado de la última sincronización.
-- La integración solo actualiza Caja Sistema; nunca efectivo, bancos ni recaudos.

BEGIN;

ALTER TABLE treasury_routes
  ADD COLUMN my_money_store_id BIGINT CHECK (my_money_store_id > 0);

CREATE UNIQUE INDEX treasury_routes_my_money_store_unique
  ON treasury_routes (my_money_store_id)
  WHERE is_active = TRUE AND my_money_store_id IS NOT NULL;

CREATE TABLE treasury_system_sync_state (
  id BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (id = TRUE),
  last_attempt_at TIMESTAMPTZ,
  last_success_at TIMESTAMPTZ,
  last_error TEXT CHECK (last_error IS NULL OR char_length(last_error) <= 300),
  last_synced_routes INTEGER NOT NULL DEFAULT 0 CHECK (last_synced_routes >= 0)
);

ALTER TABLE treasury_system_sync_state OWNER TO micaja_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON treasury_system_sync_state TO micaja_app;

COMMIT;
