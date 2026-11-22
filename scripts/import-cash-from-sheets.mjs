import { google } from "googleapis";
import pg from "pg";

const APPLY = process.argv.includes("--apply");
const COLOMBIA_YEAR = process.env.IMPORT_COLOMBIA_YEAR;
const SOURCES = [
  { sheet: "CAJA CHILE", accountSlug: "caja-chile", allowShortDate: false },
  { sheet: "CAJA COLOMBIA", accountSlug: "caja-colombia", allowShortDate: true },
];

function parseAmount(value) {
  if (!value || value.trim() === "" || value === "—" || value === "-") return 0;
  const digits = value.replace(/[^0-9]/g, "");
  return digits ? Number(digits) : 0;
}

function toIsoDate(value, allowShortDate) {
  const date = value.trim();
  if (/^\d{4}-\d{1,2}-\d{1,2}$/.test(date)) {
    const [year, month, day] = date.split("-");
    return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  }

  const fullDate = date.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (fullDate) {
    const [, day, month, year] = fullDate;
    return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  }

  const shortDate = date.match(/^(\d{1,2})[/-](\d{1,2})$/);
  if (allowShortDate && shortDate && COLOMBIA_YEAR) {
    const [, day, month] = shortDate;
    return `${COLOMBIA_YEAR}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  }

  return null;
}

function fingerprint(values) {
  let end = values.length;
  while (end > 0 && values[end - 1] === "") end -= 1;
  return values.slice(0, end).join("|");
}

function parseSource(rows, source) {
  const entries = [];
  const skippedDates = [];

  for (let index = 1; index < rows.length; index += 1) {
    const row = rows[index].map((value) => value ?? "");
    const [fecha = "", categoria = "", descripcion = "", ingresoValue = "", gastoValue = ""] = row;
    if (!fecha.trim()) continue;

    const occurredOn = toIsoDate(fecha, source.allowShortDate);
    if (!occurredOn) {
      skippedDates.push({ rowIndex: index, fecha });
      continue;
    }

    const ingreso = parseAmount(ingresoValue);
    const gasto = parseAmount(gastoValue);
    const common = {
      accountSlug: source.accountSlug,
      occurredOn,
      category: categoria.trim() || "Sin categoría",
      description: descripcion.trim(),
      sourceReference: source.sheet,
      sourceRowIndex: index,
      sourceFingerprint: fingerprint(row),
    };

    if (ingreso > 0) entries.push({ ...common, flowType: "income", amount: ingreso });
    if (gasto > 0) entries.push({ ...common, flowType: "expense", amount: gasto });
  }

  return { entries, skippedDates };
}

function getSheets() {
  const sheetId = process.env.GOOGLE_SHEET_ID;
  if (!sheetId) throw new Error("GOOGLE_SHEET_ID no está configurado");

  const auth = new google.auth.GoogleAuth({
    credentials: {
      client_email: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
      private_key: process.env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, "\n"),
    },
    scopes: ["https://www.googleapis.com/auth/spreadsheets.readonly"],
  });

  return { sheets: google.sheets({ version: "v4", auth }), sheetId };
}

function getDatabasePool() {
  const connectionString = process.env.DATABASE_URL;
  const ca = process.env.DATABASE_SSL_CA;
  if (!connectionString || !ca) {
    throw new Error("DATABASE_URL y DATABASE_SSL_CA son obligatorias con --apply");
  }

  const url = new URL(connectionString);
  return new pg.Pool({
    host: url.hostname,
    port: Number(url.port || "5432"),
    database: url.pathname.replace(/^\//, ""),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    ssl: { ca, rejectUnauthorized: true, servername: url.hostname },
    max: 1,
  });
}

async function importEntries(pool, source, entries) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const run = await client.query(
      `INSERT INTO import_runs (source_system, source_reference, status)
       VALUES ('google_sheets', $1, 'running')
       RETURNING id`,
      [source.sheet]
    );

    await client.query(
      `WITH input AS (
         SELECT * FROM jsonb_to_recordset($1::jsonb) AS entry(
           account_slug TEXT,
           occurred_on DATE,
           flow_type TEXT,
           category TEXT,
           description TEXT,
           amount NUMERIC,
           source_reference TEXT,
           source_row_index INTEGER,
           source_entry_type TEXT,
           source_fingerprint TEXT
         )
       )
       INSERT INTO cash_transactions
         (account_id, occurred_on, flow_type, category, description, amount,
          source_system, source_reference, source_row_index, source_entry_type, source_fingerprint)
       SELECT accounts.id, input.occurred_on, input.flow_type, input.category,
              input.description, input.amount, 'google_sheets', input.source_reference,
              input.source_row_index, input.source_entry_type, input.source_fingerprint
       FROM input
       INNER JOIN accounts ON accounts.slug = input.account_slug
       ON CONFLICT (source_system, source_reference, source_row_index, source_entry_type)
       WHERE source_system IS NOT NULL
       DO UPDATE SET
         occurred_on = EXCLUDED.occurred_on,
         category = EXCLUDED.category,
         description = EXCLUDED.description,
         amount = EXCLUDED.amount,
         source_fingerprint = EXCLUDED.source_fingerprint,
         updated_at = NOW()`,
      [
        JSON.stringify(
          entries.map((entry) => ({
            account_slug: entry.accountSlug,
            occurred_on: entry.occurredOn,
            flow_type: entry.flowType,
            category: entry.category,
            description: entry.description,
            amount: entry.amount,
            source_reference: entry.sourceReference,
            source_row_index: entry.sourceRowIndex,
            source_entry_type: entry.flowType,
            source_fingerprint: entry.sourceFingerprint,
          }))
        ),
      ]
    );

    await client.query(
      `UPDATE import_runs
       SET status = 'completed', completed_at = NOW(), rows_read = $2, rows_inserted = $3
       WHERE id = $1`,
      [run.rows[0].id, entries.length, entries.length]
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

const { sheets, sheetId } = getSheets();
if (SOURCES.some((source) => source.allowShortDate) && !COLOMBIA_YEAR) {
  throw new Error("IMPORT_COLOMBIA_YEAR es obligatoria para fechas DD/MM de Caja Colombia");
}

const sourcesWithData = await Promise.all(
  SOURCES.map(async (source) => {
    const response = await sheets.spreadsheets.values.get({
      spreadsheetId: sheetId,
      range: `'${source.sheet}'!A:E`,
    });
    return { source, ...parseSource(response.data.values ?? [], source) };
  })
);

for (const { source, entries, skippedDates } of sourcesWithData) {
  const total = entries.reduce((sum, entry) => sum + entry.amount, 0);
  console.log(`${source.sheet}: ${entries.length} movimientos, total ${total.toLocaleString("es-CL")}`);
  if (skippedDates.length > 0) {
    console.log(`  Fechas no importadas (${skippedDates.length}): ${JSON.stringify(skippedDates.slice(0, 5))}`);
  }
}

if (!APPLY) {
  console.log("Simulación completada. Ejecuta con --apply para escribir en PostgreSQL.");
  process.exit(0);
}

const pool = getDatabasePool();
try {
  for (const { source, entries } of sourcesWithData) {
    await importEntries(pool, source, entries);
  }
  console.log("Importación completada. Es seguro repetirla: actualiza por referencia de origen.");
} finally {
  await pool.end();
}
