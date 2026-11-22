import { spawn } from "node:child_process";
import { google } from "googleapis";

try { process.loadEnvFile?.(".env.local"); } catch { /* env can be injected by CI */ }

const APPLY = process.argv.includes("--apply");
const target = process.env.LOANS_IMPORT_SSH_TARGET;
if (!target) throw new Error("LOANS_IMPORT_SSH_TARGET es obligatoria");

function parseAmount(value) {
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

function normalizeOperation(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

function parseRows(rows) {
  const entries = [];
  const skipped = [];

  for (let index = 1; index < rows.length; index += 1) {
    const row = (rows[index] ?? []).map((value) => value ?? "");
    const occurredOn = toIsoDate(row[0]);
    const personName = String(row[1] ?? "").trim();
    const operation = normalizeOperation(row[2]);
    const amount = parseAmount(row[3]);
    if (!occurredOn || !personName || amount <= 0) {
      if (row.some((value) => String(value).trim() !== "")) skipped.push({ rowIndex: index, reason: "fecha, persona o monto inválido" });
      continue;
    }

    entries.push({
      sourceRowIndex: index,
      occurredOn,
      personName,
      direction: "receivable",
      entryType: operation.includes("prestamo") ? "loan" : "payment",
      amount,
      notes: String(row[5] ?? "").trim(),
      sourceFingerprint: row.join("|")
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
  const response = await sheets.spreadsheets.values.get({
    spreadsheetId: process.env.GOOGLE_SHEET_ID,
    range: "'LIBRO AUX PRESTAMOS'!A:F",
  });
  return parseRows(response.data.values ?? []);
}

function queryFor(entries) {
  const data = JSON.stringify(entries.map((entry) => ({
    source_row_index: entry.sourceRowIndex,
    occurred_on: entry.occurredOn,
    person_name: entry.personName,
    direction: entry.direction,
    entry_type: entry.entryType,
    amount: entry.amount,
    notes: entry.notes,
    source_fingerprint: entry.sourceFingerprint,
  }))).replaceAll("$loans$", "\\u0024loans\\u0024");
  return `BEGIN;
CREATE TEMP TABLE loan_import_input ON COMMIT DROP AS
SELECT * FROM jsonb_to_recordset($loans$${data}$loans$::jsonb) AS entry(
  source_row_index INTEGER,
  occurred_on DATE,
  person_name TEXT,
  direction TEXT,
  entry_type TEXT,
  amount NUMERIC,
  notes TEXT,
  source_fingerprint TEXT
);

INSERT INTO loan_parties (name, country_code, currency_code)
SELECT DISTINCT person_name, 'CO', 'COP' FROM loan_import_input
ON CONFLICT DO NOTHING;

INSERT INTO loan_accounts (party_id, direction, currency_code)
SELECT DISTINCT party.id, input.direction, 'COP'
FROM loan_import_input AS input
INNER JOIN loan_parties AS party
  ON party.country_code = 'CO' AND lower(btrim(party.name)) = lower(btrim(input.person_name))
ON CONFLICT (party_id, direction, currency_code)
DO UPDATE SET is_active = TRUE, updated_at = NOW();

INSERT INTO loan_entries
  (loan_account_id, occurred_on, entry_type, amount, notes,
   source_system, source_reference, source_row_index, source_fingerprint)
SELECT account.id, input.occurred_on, input.entry_type, input.amount, input.notes,
       'google_sheets', 'LIBRO AUX PRESTAMOS', input.source_row_index, input.source_fingerprint
FROM loan_import_input AS input
INNER JOIN loan_parties AS party
  ON party.country_code = 'CO' AND lower(btrim(party.name)) = lower(btrim(input.person_name))
INNER JOIN loan_accounts AS account
  ON account.party_id = party.id AND account.direction = input.direction AND account.currency_code = 'COP'
ON CONFLICT (source_system, source_reference, source_row_index)
WHERE source_system IS NOT NULL
DO UPDATE SET
  loan_account_id = EXCLUDED.loan_account_id,
  occurred_on = EXCLUDED.occurred_on,
  entry_type = EXCLUDED.entry_type,
  amount = EXCLUDED.amount,
  notes = EXCLUDED.notes,
  source_fingerprint = EXCLUDED.source_fingerprint,
  version = loan_entries.version + 1,
  updated_at = NOW();
COMMIT;`;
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

const { entries, skipped } = await readSheet();
const totals = entries.reduce((result, entry) => {
  result[entry.entryType] += entry.amount;
  return result;
}, { loan: 0, payment: 0 });
console.log(`Simulación: ${entries.length} movimientos válidos; préstamos ${totals.loan.toLocaleString("es-CO")}; abonos ${totals.payment.toLocaleString("es-CO")}.`);
if (skipped.length) console.log(`Omitidos: ${JSON.stringify(skipped)}`);

if (!APPLY) {
  console.log("No se modificó PostgreSQL. Ejecuta con --apply para importar.");
} else {
  const result = await execute(queryFor(entries));
  console.log(result.output.trim());
  console.log("Importación de Préstamos completada con idempotencia por fila de Sheets.");
}
