import { attachDatabasePool } from "@vercel/functions";
import { Pool, type PoolConfig } from "pg";

declare global {
  var micajaPostgresPool: Pool | undefined;
}

function getPostgresConfig(): PoolConfig {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL env var is not set");
  }

  const certificateAuthority = process.env.DATABASE_SSL_CA;
  if (!certificateAuthority) {
    throw new Error("DATABASE_SSL_CA env var is not set");
  }

  const url = new URL(connectionString);
  const database = url.pathname.replace(/^\//, "");
  if (!url.hostname || !database || !url.username) {
    throw new Error("DATABASE_URL no tiene host, base de datos o usuario");
  }

  return {
    // Separamos la URL para que el host usado en TLS sea exactamente el host
    // verificado por el certificado, sin depender de valores PG* del entorno.
    host: url.hostname,
    port: Number(url.port || "5432"),
    database,
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    // El certificado se configura como secreto de Vercel, no se desactiva su validación.
    ssl: {
      ca: certificateAuthority,
      rejectUnauthorized: true,
      // node-postgres negocia TLS sobre un socket ya abierto; sin este valor
      // Node validaría "localhost" en vez del host de DATABASE_URL.
      servername: url.hostname,
    },
    // El inicio lanza ~20 consultas en paralelo: con 10 conexiones se resuelven
    // en menos tandas de ida y vuelta a la base.
    max: 10,
    min: 0,
    // Conserva la conexión TLS abierta entre visitas cercanas para no repetir el
    // saludo (varias idas y vueltas) en cada página.
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  };
}

/** Pool pequeño y reutilizable para funciones serverless de Vercel. */
export function getDatabasePool(): Pool {
  if (!globalThis.micajaPostgresPool) {
    const pool = new Pool(getPostgresConfig());
    // Con Fluid Compute, mantiene viva la instancia hasta cerrar las conexiones
    // inactivas en vez de dejarlas colgadas en el servidor de PostgreSQL.
    attachDatabasePool(pool);
    globalThis.micajaPostgresPool = pool;
  }
  return globalThis.micajaPostgresPool;
}
