import { spawn } from "node:child_process";
import { google } from "googleapis";

try { process.loadEnvFile?.(".env.local"); } catch { /* local env is optional in CI */ }

const APPLY = process.argv.includes("--apply");
const CUTOFF = "2026-08-01";
const target = process.env.BUSETAS_IMPORT_SSH_TARGET;
if (!target) throw new Error("BUSETAS_IMPORT_SSH_TARGET es obligatoria");

function parseNumber(value) {
  if (value === undefined || value === null || String(value).trim() === "") return 0;
  const negative = String(value).includes("-");
  const digits = String(value).replace(/[^0-9]/g, "");
  if (!digits) return 0;
  const amount = Number.parseInt(digits, 10);
  return negative ? -amount : amount;
}

function toIsoDate(value) {
  const match = String(value ?? "").trim().match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (!match) return null;
  return `${match[3]}-${match[2].padStart(2, "0")}-${match[1].padStart(2, "0")}`;
}

function parseRows(rows) {
  const entries = [];
  const skipped = [];
  for (let index = 1; index < rows.length; index += 1) {
    const row = rows[index].map((value) => value ?? "");
    const occurredOn = toIsoDate(row[0]);
    if (!occurredOn || occurredOn < CUTOFF) continue;
    const vehicleCode = row[1].trim();
    const routeCode = row[2].trim();
    const registerDeparture = parseNumber(row[3]);
    const registerArrival = parseNumber(row[4]);
    const reportedPassengers = parseNumber(row[5]);
    const fareAmount = parseNumber(row[6]);
    const rawGross = parseNumber(row[7]);
    const hasRegisters = registerArrival > registerDeparture && registerArrival > 0;
    const calculatedPassengers = hasRegisters ? registerArrival - registerDeparture : reportedPassengers;
    const grossAmount = calculatedPassengers > 0 && fareAmount > 0 ? calculatedPassengers * fareAmount : rawGross;
    if (!vehicleCode || !routeCode || calculatedPassengers <= 0 || fareAmount <= 0 || grossAmount <= 0) {
      skipped.push({ sheetRow: index + 1, reason: "viaje incompleto", raw: row });
      continue;
    }
    entries.push({
      occurredOn, vehicleCode, routeCode, registerDeparture, registerArrival,
      reportedPassengers, calculatedPassengers, fareAmount, grossAmount,
      acpmAmount: parseNumber(row[8]), basicoAmount: parseNumber(row[9]), variosAmount: parseNumber(row[10]),
      montajeLlantaAmount: parseNumber(row[11]), otrosAmount: parseNumber(row[12]),
      notes: row[15] ?? "", sourceRowIndex: index + 1, rawPayload: row,
    });
  }
  return { entries, skipped };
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
  const response = await sheets.spreadsheets.values.get({ spreadsheetId: process.env.GOOGLE_SHEET_ID, range: "'CONTROL BUSETAS'!A:P" });
  return parseRows(response.data.values ?? []);
}

function queryFor(entries) {
  const data = JSON.stringify(entries.map((entry) => ({
    occurred_on: entry.occurredOn,
    vehicle_code: entry.vehicleCode,
    route_code: entry.routeCode,
    register_departure: entry.registerDeparture,
    register_arrival: entry.registerArrival,
    reported_passengers: entry.reportedPassengers,
    calculated_passengers: entry.calculatedPassengers,
    fare_amount: entry.fareAmount,
    gross_amount: entry.grossAmount,
    acpm_amount: entry.acpmAmount,
    basico_amount: entry.basicoAmount,
    varios_amount: entry.variosAmount,
    montaje_llanta_amount: entry.montajeLlantaAmount,
    otros_amount: entry.otrosAmount,
    notes: entry.notes,
    source_row_index: entry.sourceRowIndex,
    raw_payload: entry.rawPayload,
  }))).replaceAll("$busetas$", "\\u0024busetas\\u0024");
  return `BEGIN;
WITH input AS (
  SELECT * FROM jsonb_to_recordset($busetas$${data}$busetas$::jsonb) AS row(
    occurred_on DATE, vehicle_code TEXT, route_code TEXT, register_departure INTEGER,
    register_arrival INTEGER, reported_passengers INTEGER, calculated_passengers INTEGER,
    fare_amount NUMERIC, gross_amount NUMERIC, acpm_amount NUMERIC, basico_amount NUMERIC,
    varios_amount NUMERIC, montaje_llanta_amount NUMERIC, otros_amount NUMERIC,
    notes TEXT, source_row_index INTEGER, raw_payload JSONB
  )
), vehicles AS (
  INSERT INTO buseta_vehicles (code)
  SELECT DISTINCT vehicle_code FROM input
  ON CONFLICT (lower(btrim(code))) DO UPDATE SET updated_at = NOW()
  RETURNING id, code
), routes AS (
  INSERT INTO buseta_routes (code)
  SELECT DISTINCT route_code FROM input
  ON CONFLICT (lower(btrim(code))) DO UPDATE SET updated_at = NOW()
  RETURNING id, code
)
INSERT INTO buseta_entries
  (entry_type, occurred_on, vehicle_id, route_id, reported_passengers, calculated_passengers,
   register_departure, register_arrival, fare_amount, gross_amount, acpm_amount, basico_amount,
   varios_amount, montaje_llanta_amount, otros_amount, status, confidence, notes,
   source_system, source_row_index, raw_payload)
SELECT 'trip', input.occurred_on, vehicle.id, route.id, input.reported_passengers, input.calculated_passengers,
       input.register_departure, input.register_arrival, input.fare_amount, input.gross_amount,
       input.acpm_amount, input.basico_amount, input.varios_amount, input.montaje_llanta_amount,
       input.otros_amount, 'confirmed', 'high', input.notes, 'google_sheets', input.source_row_index,
       input.raw_payload
FROM input
INNER JOIN vehicles vehicle ON lower(btrim(vehicle.code)) = lower(btrim(input.vehicle_code))
INNER JOIN routes route ON lower(btrim(route.code)) = lower(btrim(input.route_code))
ON CONFLICT (source_system, source_row_index)
WHERE source_system = 'google_sheets' AND source_row_index IS NOT NULL
DO NOTHING;
COMMIT;`;
}

function execute(sql) {
  return new Promise((resolve, reject) => {
    const child = spawn("ssh", ["-o", "UserKnownHostsFile=/private/tmp/micaja_known_hosts", "-o", "StrictHostKeyChecking=yes", target, "sudo -u postgres psql -v ON_ERROR_STOP=1 -d micaja"], { stdio: ["pipe", "pipe", "pipe"] });
    let output = "";
    let error = "";
    child.stdout.on("data", (chunk) => { output += chunk; });
    child.stderr.on("data", (chunk) => { error += chunk; });
    child.on("error", reject);
    child.on("close", (code) => code === 0 ? resolve({ output, error }) : reject(new Error(error || `ssh finalizó con código ${code}`)));
    child.stdin.end(sql);
  });
}

const { entries, skipped } = await readSheet();
console.log(`Filas desde ${CUTOFF}: ${entries.length} válidas; ${skipped.length} omitidas.`);
console.log(JSON.stringify(entries.map((entry) => Object.fromEntries(Object.entries(entry).filter(([key]) => key !== "rawPayload"))), null, 2));
if (skipped.length) console.log("Omitidas:", JSON.stringify(skipped));
if (!APPLY) {
  console.log("Simulación completada. Ejecuta con --apply para importar.");
} else {
  const result = await execute(queryFor(entries));
  console.log(result.output.trim());
  console.log("Importación completada con idempotencia por fila de Sheets.");
}
