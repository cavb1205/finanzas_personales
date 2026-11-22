-- Algunas rutas de my-money-app expresan Caja Sistema en miles de CLP.
-- La escala se guarda por ruta para evitar conversiones globales incorrectas.

BEGIN;

ALTER TABLE treasury_routes
  ADD COLUMN my_money_scale INTEGER NOT NULL DEFAULT 1
  CHECK (my_money_scale IN (1, 1000));

COMMIT;
