-- Las primeras tablas fueron creadas por el administrador durante el bootstrap.
-- A partir de aquí el rol de aplicación administra únicamente los recursos de MiCaja.

BEGIN;

ALTER TABLE accounts OWNER TO micaja_app;
ALTER TABLE cash_transactions OWNER TO micaja_app;
ALTER TABLE import_runs OWNER TO micaja_app;

ALTER SEQUENCE accounts_id_seq OWNER TO micaja_app;
ALTER SEQUENCE cash_transactions_id_seq OWNER TO micaja_app;
ALTER SEQUENCE import_runs_id_seq OWNER TO micaja_app;

COMMIT;
