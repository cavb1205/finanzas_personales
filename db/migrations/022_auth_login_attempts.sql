-- Registro de intentos de inicio de sesión para limitar ataques de fuerza bruta.
-- Se guarda un hash de la IP (nunca la IP en claro) y se purga a las 24 horas.
BEGIN;
SET LOCAL lock_timeout = '5s';

CREATE TABLE IF NOT EXISTS auth_login_attempts (
  id BIGSERIAL PRIMARY KEY,
  client_hash TEXT NOT NULL,
  succeeded BOOLEAN NOT NULL,
  attempted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS auth_login_attempts_client_time_idx
  ON auth_login_attempts (client_hash, attempted_at DESC);
CREATE INDEX IF NOT EXISTS auth_login_attempts_time_idx
  ON auth_login_attempts (attempted_at);

ALTER TABLE auth_login_attempts OWNER TO micaja_app;
ALTER SEQUENCE auth_login_attempts_id_seq OWNER TO micaja_app;
GRANT SELECT, INSERT, DELETE ON auth_login_attempts TO micaja_app;
GRANT USAGE, SELECT ON SEQUENCE auth_login_attempts_id_seq TO micaja_app;

COMMIT;
