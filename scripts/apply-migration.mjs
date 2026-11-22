import { readFile } from "node:fs/promises";
import pg from "pg";

const migrationPath = process.argv[2];
if (!migrationPath) throw new Error("Indica el archivo de migración");

const connectionString = process.env.DATABASE_URL;
const certificateAuthority = process.env.DATABASE_SSL_CA;
if (!connectionString || !certificateAuthority) {
  throw new Error("DATABASE_URL y DATABASE_SSL_CA son obligatorias");
}

const url = new URL(connectionString);
const pool = new pg.Pool({
  host: url.hostname,
  port: Number(url.port || "5432"),
  database: url.pathname.replace(/^\//, ""),
  user: decodeURIComponent(url.username),
  password: decodeURIComponent(url.password),
  ssl: {
    ca: certificateAuthority.replace(/\\n/g, "\n"),
    rejectUnauthorized: true,
    servername: url.hostname,
  },
  max: 1,
});

const sql = await readFile(migrationPath, "utf8");
try {
  await pool.query(sql);
  console.log(`Migración aplicada: ${migrationPath}`);
} finally {
  await pool.end();
}

