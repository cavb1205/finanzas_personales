import type { PoolClient } from "pg";
import { getDatabasePool } from "@/lib/db";

export const BUSETA_CUTOFF_DATE = "2026-08-01";
export const busetaEntryTypes = ["trip", "expense", "adjustment"] as const;
export const busetaStatuses = ["confirmed", "pending_review", "rejected"] as const;
export const busetaConfidences = ["high", "medium", "low"] as const;
export const busetaExpenseCategories = ["acpm", "basico", "varios", "montaje_llanta", "otros", "sueldo", "parqueadero", "rodamiento"] as const;

export type BusetaEntryType = (typeof busetaEntryTypes)[number];
export type BusetaEntryStatus = (typeof busetaStatuses)[number];
export type BusetaConfidence = (typeof busetaConfidences)[number];
export type BusetaExpenseCategory = (typeof busetaExpenseCategories)[number];

export type BusetaLedgerEntry = {
  id: number;
  entryType: BusetaEntryType;
  fecha: string;
  buseta: string;
  ruta: string;
  pasajeros: number;
  pasajerosReportados: number | null;
  precioPasaje: number;
  regSalida: number | null;
  regLlegada: number | null;
  brutoTotal: number;
  acpm: number;
  basico: number;
  varios: number;
  montajeLlanta: number;
  otros: number;
  totalGastos: number;
  netoTotal: number;
  expenseCategory: BusetaExpenseCategory | null;
  status: BusetaEntryStatus;
  confidence: BusetaConfidence | null;
  nota: string;
  sourceSystem: "manual" | "whatsapp" | "google_sheets";
  sourceEventId: string | null;
  sourceRowIndex: number | null;
  version: number;
};

export type BusetaEntryInput = {
  occurredOn: string;
  entryType: BusetaEntryType;
  vehicleCode?: string | null;
  routeCode?: string | null;
  expenseCategory?: BusetaExpenseCategory | null;
  reportedPassengers?: number | null;
  registerDeparture?: number | null;
  registerArrival?: number | null;
  fareAmount?: number;
  grossAmount?: number;
  acpmAmount?: number;
  basicoAmount?: number;
  variosAmount?: number;
  montajeLlantaAmount?: number;
  otrosAmount?: number;
  status: BusetaEntryStatus;
  confidence?: BusetaConfidence | null;
  notes?: string;
  sourceSystem: "manual" | "whatsapp" | "google_sheets";
  sourceEventId?: string | null;
  sourceRowIndex?: number | null;
  rawPayload?: unknown;
};

export type BusetaSnapshot = {
  entries: BusetaLedgerEntry[];
  monthly: Array<{ month: string; bruto: number; gastos: number; neto: number }>;
  gastos: Array<{ month: string; acpm: number; basico: number; varios: number; montajeLlanta: number; otros: number; totalGastos: number }>;
  pendingCount: number;
};

type EntryRow = {
  id: string;
  entry_type: BusetaEntryType;
  occurred_on: string | Date;
  vehicle_code: string | null;
  route_code: string | null;
  reported_passengers: string | null;
  calculated_passengers: string | null;
  fare_amount: string;
  register_departure: string | null;
  register_arrival: string | null;
  gross_amount: string;
  acpm_amount: string;
  basico_amount: string;
  varios_amount: string;
  montaje_llanta_amount: string;
  otros_amount: string;
  total_expenses: string;
  net_amount: string;
  expense_category: BusetaExpenseCategory | null;
  status: BusetaEntryStatus;
  confidence: BusetaConfidence | null;
  notes: string;
  source_system: "manual" | "whatsapp" | "google_sheets";
  source_event_id: string | null;
  source_row_index: number | null;
  version: number;
};

function dateToDDMMYYYY(value: string | Date): string {
  if (value instanceof Date) {
    return `${String(value.getUTCDate()).padStart(2, "0")}/${String(value.getUTCMonth() + 1).padStart(2, "0")}/${value.getUTCFullYear()}`;
  }
  const [year, month, day] = value.slice(0, 10).split("-");
  return year && month && day ? `${day}/${month}/${year}` : value;
}

function numberOrNull(value: string | null): number | null {
  return value === null ? null : Number(value);
}

function toEntry(row: EntryRow): BusetaLedgerEntry {
  return {
    id: Number(row.id),
    entryType: row.entry_type,
    fecha: dateToDDMMYYYY(row.occurred_on),
    buseta: row.vehicle_code ?? "",
    ruta: row.route_code ?? "",
    pasajeros: Number(row.calculated_passengers ?? row.reported_passengers ?? 0),
    pasajerosReportados: numberOrNull(row.reported_passengers),
    precioPasaje: Number(row.fare_amount),
    regSalida: numberOrNull(row.register_departure),
    regLlegada: numberOrNull(row.register_arrival),
    brutoTotal: Number(row.gross_amount),
    acpm: Number(row.acpm_amount),
    basico: Number(row.basico_amount),
    varios: Number(row.varios_amount),
    montajeLlanta: Number(row.montaje_llanta_amount),
    otros: Number(row.otros_amount),
    totalGastos: Number(row.total_expenses),
    netoTotal: Number(row.net_amount),
    expenseCategory: row.expense_category,
    status: row.status,
    confidence: row.confidence,
    nota: row.notes,
    sourceSystem: row.source_system,
    sourceEventId: row.source_event_id,
    sourceRowIndex: row.source_row_index,
    version: row.version,
  };
}

const entrySelect = `
  SELECT entry.id, entry.entry_type, entry.occurred_on,
         vehicle.code AS vehicle_code, route.code AS route_code,
         entry.reported_passengers, entry.calculated_passengers, entry.fare_amount,
         entry.register_departure, entry.register_arrival, entry.gross_amount,
         entry.acpm_amount, entry.basico_amount, entry.varios_amount,
         entry.montaje_llanta_amount, entry.otros_amount, entry.total_expenses,
         entry.net_amount, entry.expense_category, entry.status, entry.confidence,
         entry.notes, entry.source_system, entry.source_event_id,
         entry.source_row_index, entry.version
  FROM buseta_entries AS entry
  LEFT JOIN buseta_vehicles AS vehicle ON vehicle.id = entry.vehicle_id
  LEFT JOIN buseta_routes AS route ON route.id = entry.route_id
`;

function normalizeDate(value: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const match = value.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (!match) throw new Error("Fecha de Busetas inválida");
  return `${match[3]}-${match[2].padStart(2, "0")}-${match[1].padStart(2, "0")}`;
}

async function lookupId(client: PoolClient, table: "buseta_vehicles" | "buseta_routes", code?: string | null): Promise<number | null> {
  const value = code?.trim();
  if (!value) return null;
  const result = await client.query<{ id: string }>(
    `INSERT INTO ${table} (code) VALUES ($1)
     ON CONFLICT (lower(btrim(code))) DO UPDATE SET updated_at = NOW()
     RETURNING id`,
    [value]
  );
  return Number(result.rows[0].id);
}

function deriveFinancials(input: BusetaEntryInput) {
  const reportedPassengers = input.reportedPassengers ?? null;
  const hasRegisters = input.sourceSystem !== "manual"
    && input.registerDeparture !== null && input.registerDeparture !== undefined
    && input.registerArrival !== null && input.registerArrival !== undefined
    && input.registerArrival > input.registerDeparture;
  const calculatedPassengers = input.entryType === "trip"
    ? (hasRegisters ? input.registerArrival! - input.registerDeparture! : reportedPassengers ?? 0)
    : 0;
  const fareAmount = input.entryType === "trip" ? Math.max(0, input.fareAmount ?? 0) : 0;
  const grossAmount = input.entryType === "trip"
    ? (calculatedPassengers > 0 && fareAmount > 0 ? calculatedPassengers * fareAmount : Math.max(0, input.grossAmount ?? 0))
    : 0;
  return { reportedPassengers, calculatedPassengers, fareAmount, grossAmount };
}

export async function getBusetaSnapshot(fromDate = BUSETA_CUTOFF_DATE): Promise<BusetaSnapshot> {
  const pool = getDatabasePool();
  const [entriesResult, monthlyResult, expensesResult, pendingResult] = await Promise.all([
    pool.query<EntryRow>(`${entrySelect} WHERE entry.occurred_on >= $1 ORDER BY entry.occurred_on DESC, entry.id DESC`, [fromDate]),
    pool.query<{ month: string; bruto: string; gastos: string; neto: string }>(
      `SELECT to_char(occurred_on, 'YYYY-MM') AS month,
              COALESCE(SUM(gross_amount) FILTER (WHERE status = 'confirmed'), 0) AS bruto,
              COALESCE(SUM(total_expenses) FILTER (WHERE status = 'confirmed'), 0) AS gastos,
              COALESCE(SUM(net_amount) FILTER (WHERE status = 'confirmed'), 0) AS neto
       FROM buseta_entries WHERE occurred_on >= $1 GROUP BY 1 ORDER BY 1`, [fromDate]
    ),
    pool.query<{ month: string; acpm: string; basico: string; varios: string; montaje_llanta: string; otros: string; total_gastos: string }>(
      `SELECT to_char(occurred_on, 'YYYY-MM') AS month,
              COALESCE(SUM(acpm_amount) FILTER (WHERE status = 'confirmed'), 0) AS acpm,
              COALESCE(SUM(basico_amount) FILTER (WHERE status = 'confirmed'), 0) AS basico,
              COALESCE(SUM(varios_amount) FILTER (WHERE status = 'confirmed'), 0) AS varios,
              COALESCE(SUM(montaje_llanta_amount) FILTER (WHERE status = 'confirmed'), 0) AS montaje_llanta,
              COALESCE(SUM(otros_amount) FILTER (WHERE status = 'confirmed'), 0) AS otros,
              COALESCE(SUM(total_expenses) FILTER (WHERE status = 'confirmed'), 0) AS total_gastos
       FROM buseta_entries WHERE occurred_on >= $1 GROUP BY 1 ORDER BY 1`, [fromDate]
    ),
    pool.query<{ count: string }>("SELECT COUNT(*) FROM buseta_entries WHERE status = 'pending_review' AND occurred_on >= $1", [fromDate]),
  ]);

  return {
    entries: entriesResult.rows.map(toEntry),
    monthly: monthlyResult.rows.map((row) => ({ month: row.month, bruto: Number(row.bruto), gastos: Number(row.gastos), neto: Number(row.neto) })),
    gastos: expensesResult.rows.map((row) => ({ month: row.month, acpm: Number(row.acpm), basico: Number(row.basico), varios: Number(row.varios), montajeLlanta: Number(row.montaje_llanta), otros: Number(row.otros), totalGastos: Number(row.total_gastos) })),
    pendingCount: Number(pendingResult.rows[0]?.count ?? 0),
  };
}

async function selectEntry(client: PoolClient, id: number): Promise<BusetaLedgerEntry | null> {
  const result = await client.query<EntryRow>(`${entrySelect} WHERE entry.id = $1`, [id]);
  return result.rows[0] ? toEntry(result.rows[0]) : null;
}

export async function createBusetaEntry(input: BusetaEntryInput): Promise<{ entry: BusetaLedgerEntry; duplicate: boolean }> {
  const client = await getDatabasePool().connect();
  try {
    await client.query("BEGIN");
    const occurredOn = normalizeDate(input.occurredOn);
    if (occurredOn < BUSETA_CUTOFF_DATE) {
      throw new Error(`Los reportes de Busetas se registran desde el ${BUSETA_CUTOFF_DATE.split("-").reverse().join("/")}`);
    }
    const vehicleId = await lookupId(client, "buseta_vehicles", input.vehicleCode);
    const routeId = await lookupId(client, "buseta_routes", input.routeCode);
    const financials = deriveFinancials(input);
    const result = await client.query<{ id: string; was_duplicate: boolean }>(
      `INSERT INTO buseta_entries
        (entry_type, occurred_on, vehicle_id, route_id, expense_category,
         reported_passengers, calculated_passengers, register_departure, register_arrival,
         fare_amount, gross_amount, acpm_amount, basico_amount, varios_amount,
         montaje_llanta_amount, otros_amount, status, confidence, notes,
         source_system, source_event_id, source_row_index, raw_payload)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14,
               $15, $16, $17, $18, $19, $20, $21, $22, $23)
       ON CONFLICT (source_system, source_event_id)
       WHERE source_system = 'whatsapp' AND source_event_id IS NOT NULL
       DO UPDATE SET updated_at = NOW()
       RETURNING id, (xmax <> 0) AS was_duplicate`,
      [
        input.entryType, occurredOn, vehicleId, routeId, input.expenseCategory ?? null,
        financials.reportedPassengers, financials.calculatedPassengers,
        input.registerDeparture ?? null, input.registerArrival ?? null,
        financials.fareAmount, financials.grossAmount, input.acpmAmount ?? 0, input.basicoAmount ?? 0,
        input.variosAmount ?? 0, input.montajeLlantaAmount ?? 0, input.otrosAmount ?? 0,
        input.status, input.confidence ?? null, input.notes ?? "", input.sourceSystem,
        input.sourceEventId ?? null, input.sourceRowIndex ?? null, JSON.stringify(input.rawPayload ?? {}),
      ]
    );
    const entry = await selectEntry(client, Number(result.rows[0].id));
    if (!entry) throw new Error("No se pudo leer el registro de Busetas creado");
    await client.query("COMMIT");
    return { entry, duplicate: Boolean(result.rows[0].was_duplicate) };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function updateBusetaEntry(id: number, version: number, input: BusetaEntryInput): Promise<BusetaLedgerEntry> {
  const client = await getDatabasePool().connect();
  try {
    await client.query("BEGIN");
    const occurredOn = normalizeDate(input.occurredOn);
    if (occurredOn < BUSETA_CUTOFF_DATE) {
      throw new Error(`Los reportes de Busetas se registran desde el ${BUSETA_CUTOFF_DATE.split("-").reverse().join("/")}`);
    }
    const vehicleId = await lookupId(client, "buseta_vehicles", input.vehicleCode);
    const routeId = await lookupId(client, "buseta_routes", input.routeCode);
    const financials = deriveFinancials(input);
    const result = await client.query<{ id: string }>(
      `UPDATE buseta_entries AS entry
       SET entry_type = $1, occurred_on = $2, vehicle_id = $3, route_id = $4,
           expense_category = $5, reported_passengers = $6, calculated_passengers = $7,
           register_departure = $8, register_arrival = $9, fare_amount = $10,
           gross_amount = $11, acpm_amount = $12, basico_amount = $13,
           varios_amount = $14, montaje_llanta_amount = $15, otros_amount = $16,
           status = $17, confidence = $18, notes = $19, version = version + 1,
           updated_at = NOW()
       WHERE entry.id = $20 AND entry.version = $21
       RETURNING entry.id`,
      [
        input.entryType, occurredOn, vehicleId, routeId, input.expenseCategory ?? null,
        financials.reportedPassengers, financials.calculatedPassengers,
        input.registerDeparture ?? null, input.registerArrival ?? null, financials.fareAmount,
        financials.grossAmount, input.acpmAmount ?? 0, input.basicoAmount ?? 0,
        input.variosAmount ?? 0, input.montajeLlantaAmount ?? 0, input.otrosAmount ?? 0,
        input.status, input.confidence ?? null, input.notes ?? "", id, version,
      ]
    );
    if (!result.rowCount) throw new Error("El registro cambió o ya no existe. Actualiza la página.");
    const entry = await selectEntry(client, id);
    if (!entry) throw new Error("No se pudo leer el registro actualizado");
    await client.query("COMMIT");
    return entry;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function deleteBusetaEntry(id: number, version: number): Promise<void> {
  const result = await getDatabasePool().query(
    "DELETE FROM buseta_entries WHERE id = $1 AND version = $2",
    [id, version]
  );
  if (!result.rowCount) throw new Error("El registro cambió o ya no existe. Actualiza la página.");
}
