import { google } from "googleapis";
import pg from "pg";

const APPLY = process.argv.includes("--apply");
const SOURCE_SYSTEM = "google_sheets";
const SOURCE_REFERENCE = "PORTAFOLIO";

function parseUsd(value) {
  if (!value || value.trim() === "" || value === "—" || value === "-") return 0;
  const negative = value.includes("-");
  let normalized = value.replace(/\$USD/g, "").replace(/\$/g, "").trim().replace("-", "");
  if (normalized.includes(".") && normalized.includes(",")) {
    normalized = normalized.replace(/\./g, "").replace(",", ".");
  } else if (normalized.includes(",")) {
    normalized = normalized.replace(",", ".");
  }
  const amount = Number.parseFloat(normalized);
  return Number.isFinite(amount) ? (negative ? -amount : amount) : 0;
}

function toIsoDate(value) {
  const match = value.trim().match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (!match) return null;
  const [, day, month, year] = match;
  return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
}

function assetMetadata(symbol) {
  if (symbol === "BTC") {
    return { name: "Bitcoin", marketSymbol: "BTC-USD", assetType: "crypto" };
  }
  return { name: symbol, marketSymbol: symbol, assetType: "stock" };
}

function parseRows(rows) {
  const operations = [];
  const skipped = [];

  for (let index = 1; index < rows.length; index += 1) {
    const row = rows[index].map((value) => value ?? "");
    const [rawSymbol = "", , rawDate = "", rawQuantity = "", rawPrice = "", rawInvested = ""] = row;
    const symbol = rawSymbol.trim().toUpperCase();
    if (!symbol) continue;

    const occurredOn = toIsoDate(rawDate);
    const quantity = parseUsd(rawQuantity);
    const unitPrice = parseUsd(rawPrice);
    const grossAmount = parseUsd(rawInvested);
    if (!occurredOn || quantity <= 0 || unitPrice <= 0 || grossAmount <= 0) {
      skipped.push({ sheetRow: index + 1, symbol, reason: "fecha, cantidad, precio o inversión no válida" });
      continue;
    }

    operations.push({
      sheetRow: index + 1,
      sourceRowIndex: index,
      symbol,
      occurredOn,
      quantity,
      unitPrice,
      grossAmount,
      ...assetMetadata(symbol),
    });
  }

  return { operations, skipped };
}

function getSheets() {
  if (!process.env.GOOGLE_SHEET_ID) throw new Error("GOOGLE_SHEET_ID no está configurado");
  const auth = new google.auth.GoogleAuth({
    credentials: {
      client_email: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
      private_key: process.env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, "\n"),
    },
    scopes: ["https://www.googleapis.com/auth/spreadsheets.readonly"],
  });
  return { sheets: google.sheets({ version: "v4", auth }), sheetId: process.env.GOOGLE_SHEET_ID };
}

function getPool() {
  const connectionString = process.env.DATABASE_URL;
  const ca = process.env.DATABASE_SSL_CA;
  if (!connectionString || !ca) throw new Error("DATABASE_URL y DATABASE_SSL_CA son obligatorias con --apply");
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

async function importOperations(pool, operations) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const broker = await client.query(
      "SELECT id FROM portfolio_brokers WHERE name = 'Sin especificar' AND is_active = TRUE"
    );
    if (!broker.rows[0]) throw new Error("No existe el broker inicial de Portafolio");

    let imported = 0;
    let existing = 0;
    for (const operation of operations) {
      const asset = await client.query(
        `INSERT INTO portfolio_assets (symbol, market_symbol, name, asset_type)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (symbol) DO UPDATE SET updated_at = NOW()
         RETURNING id`,
        [operation.symbol, operation.marketSymbol, operation.name, operation.assetType]
      );
      const result = await client.query(
        `INSERT INTO portfolio_operations
          (broker_id, asset_id, occurred_on, operation_type, quantity, unit_price, gross_amount, fee_amount, notes,
           source_system, source_reference, source_row_index)
         VALUES ($1, $2, $3, 'buy', $4, $5, $6, 0, 'Importado desde Google Sheets', $7, $8, $9)
         ON CONFLICT (source_system, source_reference, source_row_index)
         WHERE source_system IS NOT NULL
         DO NOTHING`,
        [broker.rows[0].id, asset.rows[0].id, operation.occurredOn, operation.quantity, operation.unitPrice, operation.grossAmount, SOURCE_SYSTEM, SOURCE_REFERENCE, operation.sourceRowIndex]
      );
      if (result.rowCount === 1) imported += 1;
      else existing += 1;
    }
    await client.query("COMMIT");
    return { imported, existing };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

const { sheets, sheetId } = getSheets();
const response = await sheets.spreadsheets.values.get({ spreadsheetId: sheetId, range: "'PORTAFOLIO'!A:F" });
const { operations, skipped } = parseRows(response.data.values ?? []);
console.log(`Operaciones válidas: ${operations.length}; omitidas: ${skipped.length}`);
if (skipped.length > 0) console.log(`Filas omitidas: ${JSON.stringify(skipped)}`);

if (!APPLY) {
  console.log("Simulación completada. Ejecuta con --apply para escribir en PostgreSQL.");
  process.exit(0);
}

const pool = getPool();
try {
  const result = await importOperations(pool, operations);
  console.log(`Importación completada: ${result.imported} nuevas, ${result.existing} ya existentes.`);
} finally {
  await pool.end();
}
