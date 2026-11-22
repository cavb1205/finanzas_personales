import { spawn } from "node:child_process";
import { google } from "googleapis";

const target = process.env.PORTFOLIO_IMPORT_SSH_TARGET;
if (!target) throw new Error("PORTFOLIO_IMPORT_SSH_TARGET es obligatoria");

function parseUsd(value) {
  if (!value || value.trim() === "" || value === "—" || value === "-") return 0;
  let normalized = value.replace(/\$USD/g, "").replace(/\$/g, "").trim();
  if (normalized.includes(".") && normalized.includes(",")) normalized = normalized.replace(/\./g, "").replace(",", ".");
  else if (normalized.includes(",")) normalized = normalized.replace(",", ".");
  const amount = Number.parseFloat(normalized);
  return Number.isFinite(amount) ? amount : 0;
}

function toIsoDate(value) {
  const match = value.trim().match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (!match) return null;
  const [, day, month, year] = match;
  return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
}

function metadata(symbol) {
  return symbol === "BTC"
    ? { name: "Bitcoin", marketSymbol: "BTC-USD", assetType: "crypto" }
    : { name: symbol, marketSymbol: symbol, assetType: "stock" };
}

function parseRows(rows) {
  const operations = [];
  const skipped = [];
  for (let index = 1; index < rows.length; index += 1) {
    const [rawSymbol = "", , rawDate = "", rawQuantity = "", rawPrice = "", rawInvested = ""] = rows[index].map((value) => value ?? "");
    const symbol = rawSymbol.trim().toUpperCase();
    if (!symbol) continue;
    const occurredOn = toIsoDate(rawDate);
    const quantity = parseUsd(rawQuantity);
    const unitPrice = parseUsd(rawPrice);
    const grossAmount = parseUsd(rawInvested);
    if (!occurredOn || quantity <= 0 || unitPrice <= 0 || grossAmount <= 0) {
      skipped.push(index + 1);
      continue;
    }
    operations.push({ sourceRowIndex: index, symbol, occurredOn, quantity, unitPrice, grossAmount, ...metadata(symbol) });
  }
  return { operations, skipped };
}

async function readSheet() {
  const auth = new google.auth.GoogleAuth({
    credentials: {
      client_email: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
      private_key: process.env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, "\n"),
    },
    scopes: ["https://www.googleapis.com/auth/spreadsheets.readonly"],
  });
  const sheets = google.sheets({ version: "v4", auth });
  const response = await sheets.spreadsheets.values.get({
    spreadsheetId: process.env.GOOGLE_SHEET_ID,
    range: "'PORTAFOLIO'!A:F",
  });
  return parseRows(response.data.values ?? []);
}

function queryFor(operations) {
  const data = JSON.stringify(operations.map((operation) => ({
    source_row_index: operation.sourceRowIndex,
    symbol: operation.symbol,
    occurred_on: operation.occurredOn,
    quantity: operation.quantity,
    unit_price: operation.unitPrice,
    gross_amount: operation.grossAmount,
    name: operation.name,
    market_symbol: operation.marketSymbol,
    asset_type: operation.assetType,
  }))).replaceAll("$portfolio$", "\\u0024portfolio");
  return `BEGIN;
WITH input AS (
  SELECT * FROM jsonb_to_recordset($portfolio$${data}$portfolio$::jsonb) AS row(
    source_row_index INTEGER, symbol TEXT, occurred_on DATE, quantity NUMERIC,
    unit_price NUMERIC, gross_amount NUMERIC, name TEXT, market_symbol TEXT, asset_type TEXT
  )
), broker AS (
  SELECT id FROM portfolio_brokers WHERE name = 'Sin especificar' AND is_active = TRUE
), upserted_assets AS (
  INSERT INTO portfolio_assets (symbol, market_symbol, name, asset_type)
  SELECT DISTINCT symbol, market_symbol, name, asset_type FROM input
  ON CONFLICT (symbol) DO UPDATE SET updated_at = NOW()
  RETURNING id, symbol
)
INSERT INTO portfolio_operations
  (broker_id, asset_id, occurred_on, operation_type, quantity, unit_price, gross_amount, fee_amount, notes,
   source_system, source_reference, source_row_index)
SELECT broker.id, asset.id, input.occurred_on, 'buy', input.quantity, input.unit_price, input.gross_amount, 0,
       'Importado desde Google Sheets', 'google_sheets', 'PORTAFOLIO', input.source_row_index
FROM input
INNER JOIN broker ON TRUE
INNER JOIN portfolio_assets AS asset ON asset.symbol = input.symbol
ON CONFLICT (source_system, source_reference, source_row_index)
WHERE source_system IS NOT NULL
DO NOTHING;
COMMIT;
`;
}

function execute(sql) {
  return new Promise((resolve, reject) => {
    const child = spawn("ssh", [
      "-o", "UserKnownHostsFile=/private/tmp/micaja_known_hosts",
      "-o", "StrictHostKeyChecking=yes",
      target,
      "sudo -u postgres psql -v ON_ERROR_STOP=1 -d micaja",
    ], { stdio: ["pipe", "pipe", "pipe"] });
    let output = "";
    let error = "";
    child.stdout.on("data", (chunk) => { output += chunk; });
    child.stderr.on("data", (chunk) => { error += chunk; });
    child.on("error", reject);
    child.on("close", (code) => code === 0 ? resolve({ output, error }) : reject(new Error(error || `ssh finalizó con código ${code}`)));
    child.stdin.end(sql);
  });
}

const { operations, skipped } = await readSheet();
const result = await execute(queryFor(operations));
console.log(`Importación finalizada: ${operations.length} operaciones válidas; ${skipped.length} omitidas (${skipped.join(", ")}).`);
console.log(result.output.trim());
