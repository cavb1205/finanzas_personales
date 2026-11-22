-- Permisos de la tabla añadida en la migración 003 para el rol de la aplicación.
-- No modifica movimientos ni categorías.

BEGIN;

ALTER TABLE cash_categories OWNER TO micaja_app;
ALTER SEQUENCE cash_categories_id_seq OWNER TO micaja_app;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE cash_categories TO micaja_app;
GRANT USAGE, SELECT ON SEQUENCE cash_categories_id_seq TO micaja_app;

COMMIT;
