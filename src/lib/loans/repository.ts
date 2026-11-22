import { getPrestamos, type Prestamo } from "@/lib/sheets";
import { appendRow, deleteRow, readRow, updateRow } from "@/lib/sheets-write";
import { rowFingerprint } from "@/lib/utils";
import type { PoolClient } from "pg";
import { getDatabasePool } from "@/lib/db";
import type {
  LoanDirection,
  LoanEntry,
  LoanEntryInput,
  LoanEntryMutation,
  LoanEntryType,
  LoanLedger,
  LoanPersonSummary,
} from "./types";

export interface LoansRepository {
  getLedger(): Promise<LoanLedger>;
  create(input: LoanEntryInput): Promise<void>;
  update(input: LoanEntryMutation): Promise<void>;
  delete(input: { id: number; fingerprint: string }): Promise<void>;
}

const SHEET = "LIBRO AUX PRESTAMOS";

function toIsoDate(value: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const match = value.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (!match) throw new Error("Formato de fecha no válido");
  return `${match[3]}-${match[2].padStart(2, "0")}-${match[1].padStart(2, "0")}`;
}

function parseSheetAmount(value: string): number {
  const digits = value.replace(/[^0-9-]/g, "");
  const amount = Number.parseInt(digits, 10);
  return Number.isFinite(amount) ? amount : 0;
}

function toDisplayDate(value: string | Date): string {
  const isoDate = value instanceof Date ? value.toISOString().slice(0, 10) : value.slice(0, 10);
  const [year, month, day] = isoDate.split("-");
  return `${day}/${month}/${year}`;
}

function operationToEntryType(operation: string): LoanEntryType {
  const normalized = operation.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  return normalized.includes("prestamo") ? "loan" : "payment";
}

function entryTypeToOperation(entryType: LoanEntryType): string {
  return entryType === "loan" ? "PRÉSTAMO" : "ABONO";
}

function entryRawRow(entry: Pick<LoanEntry, "fecha" | "persona" | "direction" | "entryType" | "monto" | "observaciones">): string[] {
  return [entry.fecha, entry.persona, entry.direction, entry.entryType, String(entry.monto), entry.observaciones];
}

function entryFingerprint(entry: Pick<LoanEntry, "fecha" | "persona" | "direction" | "entryType" | "monto" | "observaciones">): string {
  return rowFingerprint(entryRawRow(entry));
}

function buildLedger(movimientos: LoanEntry[], dataSource: LoanLedger["dataSource"]): LoanLedger {
  const summaryMap = new Map<string, LoanPersonSummary>();

  for (const movimiento of movimientos) {
    const personKey = movimiento.personId
      ? `id:${movimiento.personId}`
      : `name:${movimiento.persona.toLocaleLowerCase("es")}`;
    const key = `${personKey}::${movimiento.direction}`;
    const current = summaryMap.get(key) ?? {
      personId: movimiento.personId ?? movimiento.id,
      persona: movimiento.persona,
      direction: movimiento.direction,
      totalPrestado: 0,
      totalAbonado: 0,
      saldoPendiente: 0,
      movimientos: 0,
    };
    current.movimientos += 1;
    if (movimiento.entryType === "loan") current.totalPrestado += movimiento.monto;
    else current.totalAbonado += movimiento.monto;
    current.saldoPendiente = current.totalPrestado - current.totalAbonado;
    summaryMap.set(key, current);
  }

  const resumen = Array.from(summaryMap.values()).sort((left, right) => {
    if (left.saldoPendiente !== right.saldoPendiente) return right.saldoPendiente - left.saldoPendiente;
    return left.persona.localeCompare(right.persona, "es");
  });
  const totalPorCobrar = resumen
    .filter((item) => item.direction === "receivable")
    .reduce((sum, item) => sum + Math.max(item.saldoPendiente, 0), 0);
  const totalPorPagar = resumen
    .filter((item) => item.direction === "payable")
    .reduce((sum, item) => sum + Math.max(item.saldoPendiente, 0), 0);

  return {
    movimientos,
    resumen,
    totalPorCobrar,
    totalPorPagar,
    flujoNeto: totalPorCobrar - totalPorPagar,
    personasActivas: new Set(resumen.filter((item) => item.saldoPendiente > 0).map((item) => item.persona.toLocaleLowerCase("es"))).size,
    dataSource,
  };
}

function sheetEntryToLoan(entry: Prestamo): LoanEntry {
  const fecha = entry.fecha;
  const loanEntry: LoanEntry = {
    id: entry.rowIndex ?? 0,
    fecha,
    persona: entry.persona.trim(),
    direction: "receivable",
    entryType: operationToEntryType(entry.operacion),
    monto: entry.monto,
    moneda: "COP",
    observaciones: entry.observaciones.trim(),
    rowIndex: entry.rowIndex ?? 0,
    rawRow: [],
  };
  loanEntry.rawRow = entryRawRow(loanEntry);
  return loanEntry;
}

function toSheetRow(input: LoanEntryInput): string[] {
  return [
    input.fecha,
    input.persona.trim(),
    entryTypeToOperation(input.entryType),
    String(input.monto),
    "COP",
    input.observaciones.trim(),
  ];
}

class SheetsLoansRepository implements LoansRepository {
  async getLedger(): Promise<LoanLedger> {
    const { movimientos } = await getPrestamos();
    return buildLedger(movimientos.map(sheetEntryToLoan), "sheets");
  }

  async create(input: LoanEntryInput): Promise<void> {
    await appendRow(SHEET, toSheetRow(input));
  }

  async update(input: LoanEntryMutation): Promise<void> {
    const currentRow = await readRow(SHEET, input.id);
    if (!currentRow) throw new Error("El movimiento ya no existe");
    const current = sheetEntryToLoan({
      fecha: currentRow[0] ?? "",
      persona: currentRow[1] ?? "",
      operacion: currentRow[2] ?? "",
      monto: parseSheetAmount(currentRow[3] ?? ""),
      moneda: currentRow[4] || "COP",
      observaciones: currentRow[5] ?? "",
      rowIndex: input.id,
      rawRow: currentRow,
    });
    if (entryFingerprint(current) !== input.fingerprint) {
      throw new Error("El movimiento fue modificado externamente. Recarga la página e intenta de nuevo.");
    }
    await updateRow(SHEET, input.id, toSheetRow(input));
  }

  async delete(input: { id: number; fingerprint: string }): Promise<void> {
    const currentRow = await readRow(SHEET, input.id);
    if (!currentRow) throw new Error("El movimiento ya no existe");
    const current = sheetEntryToLoan({
      fecha: currentRow[0] ?? "",
      persona: currentRow[1] ?? "",
      operacion: currentRow[2] ?? "",
      monto: parseSheetAmount(currentRow[3] ?? ""),
      moneda: currentRow[4] || "COP",
      observaciones: currentRow[5] ?? "",
      rowIndex: input.id,
      rawRow: currentRow,
    });
    if (entryFingerprint(current) !== input.fingerprint) {
      throw new Error("El movimiento fue modificado externamente. Recarga la página e intenta de nuevo.");
    }
    await deleteRow(SHEET, input.id);
  }
}

type DatabaseLoanEntry = {
  id: string;
  occurred_on: string | Date;
  person_id: string;
  person_name: string;
  direction: LoanDirection;
  entry_type: LoanEntryType;
  amount: string;
  notes: string;
};

function databaseEntryToLoan(row: DatabaseLoanEntry): LoanEntry {
  const entry: LoanEntry = {
    id: Number(row.id),
    personId: Number(row.person_id),
    fecha: toDisplayDate(row.occurred_on),
    persona: row.person_name,
    direction: row.direction,
    entryType: row.entry_type,
    monto: Number(row.amount),
    moneda: "COP",
    observaciones: row.notes,
    rowIndex: Number(row.id),
    rawRow: [],
  };
  entry.rawRow = entryRawRow(entry);
  return entry;
}

async function resolveAccount(client: PoolClient, personName: string, direction: LoanDirection, personId?: number): Promise<number> {
  const normalizedName = personName.trim();
  const partyResult = personId
    ? await client.query<{ id: string }>(
      `SELECT id FROM loan_parties WHERE id = $1 AND country_code = 'CO' FOR UPDATE`,
      [personId]
    )
    : await client.query<{ id: string }>(
      `SELECT id FROM loan_parties
       WHERE country_code = 'CO' AND lower(btrim(name)) = lower(btrim($1))
       FOR UPDATE`,
      [normalizedName]
    );
  if (personId && !partyResult.rows[0]) throw new Error("La persona seleccionada no existe");
  const partyId = partyResult.rows[0]
    ? Number(partyResult.rows[0].id)
    : Number((await client.query<{ id: string }>(
      `INSERT INTO loan_parties (name, country_code, currency_code)
       VALUES ($1, 'CO', 'COP') RETURNING id`,
      [normalizedName]
    )).rows[0].id);

  const accountResult = await client.query<{ id: string }>(
    `INSERT INTO loan_accounts (party_id, direction, currency_code, is_active)
     VALUES ($1, $2, 'COP', TRUE)
     ON CONFLICT (party_id, direction, currency_code)
     DO UPDATE SET is_active = TRUE, updated_at = NOW()
     RETURNING id`,
    [partyId, direction]
  );
  return Number(accountResult.rows[0].id);
}

class PostgresLoansRepository implements LoansRepository {
  async getLedger(): Promise<LoanLedger> {
    const { rows } = await getDatabasePool().query<DatabaseLoanEntry>(
      `SELECT entry.id, entry.occurred_on, party.id AS person_id, party.name AS person_name,
              account.direction, entry.entry_type, entry.amount, entry.notes
       FROM loan_entries AS entry
       INNER JOIN loan_accounts AS account ON account.id = entry.loan_account_id
       INNER JOIN loan_parties AS party ON party.id = account.party_id
       ORDER BY entry.occurred_on DESC, entry.id DESC`
    );
    return buildLedger(rows.map(databaseEntryToLoan), "postgres");
  }

  async create(input: LoanEntryInput): Promise<void> {
    const client = await getDatabasePool().connect();
    try {
      await client.query("BEGIN");
      const accountId = await resolveAccount(client, input.persona, input.direction, input.personId);
      await client.query(
        `INSERT INTO loan_entries (loan_account_id, occurred_on, entry_type, amount, notes)
         VALUES ($1, $2, $3, $4, $5)`,
        [accountId, toIsoDate(input.fecha), input.entryType, input.monto, input.observaciones.trim()]
      );
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  async update(input: LoanEntryMutation): Promise<void> {
    const client = await getDatabasePool().connect();
    try {
      await client.query("BEGIN");
      const current = await client.query<DatabaseLoanEntry>(
        `SELECT entry.id, entry.occurred_on, party.id AS person_id, party.name AS person_name,
                account.direction, entry.entry_type, entry.amount, entry.notes
         FROM loan_entries AS entry
         INNER JOIN loan_accounts AS account ON account.id = entry.loan_account_id
         INNER JOIN loan_parties AS party ON party.id = account.party_id
         WHERE entry.id = $1
         FOR UPDATE OF entry`,
        [input.id]
      );
      const currentRow = current.rows[0];
      if (!currentRow) throw new Error("El movimiento ya no existe");
      const currentEntry = databaseEntryToLoan(currentRow);
      if (entryFingerprint(currentEntry) !== input.fingerprint) {
        throw new Error("El movimiento fue modificado externamente. Recarga la página e intenta de nuevo.");
      }
      const accountId = await resolveAccount(client, input.persona, input.direction, input.personId);
      await client.query(
        `UPDATE loan_entries
         SET loan_account_id = $2, occurred_on = $3, entry_type = $4, amount = $5,
             notes = $6, version = version + 1, updated_at = NOW()
         WHERE id = $1`,
        [input.id, accountId, toIsoDate(input.fecha), input.entryType, input.monto, input.observaciones.trim()]
      );
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  async delete(input: { id: number; fingerprint: string }): Promise<void> {
    const client = await getDatabasePool().connect();
    try {
      await client.query("BEGIN");
      const current = await client.query<DatabaseLoanEntry>(
        `SELECT entry.id, entry.occurred_on, party.id AS person_id, party.name AS person_name,
                account.direction, entry.entry_type, entry.amount, entry.notes
         FROM loan_entries AS entry
         INNER JOIN loan_accounts AS account ON account.id = entry.loan_account_id
         INNER JOIN loan_parties AS party ON party.id = account.party_id
         WHERE entry.id = $1
         FOR UPDATE OF entry`,
        [input.id]
      );
      const currentRow = current.rows[0];
      if (!currentRow) throw new Error("El movimiento ya no existe");
      if (entryFingerprint(databaseEntryToLoan(currentRow)) !== input.fingerprint) {
        throw new Error("El movimiento fue modificado externamente. Recarga la página e intenta de nuevo.");
      }
      await client.query("DELETE FROM loan_entries WHERE id = $1", [input.id]);
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
}

class ConfiguredLoansRepository implements LoansRepository {
  private readonly sheets = new SheetsLoansRepository();
  private readonly postgres = new PostgresLoansRepository();

  private repository(): LoansRepository {
    return (process.env.PRESTAMOS_DATA_SOURCE ?? "sheets") === "postgres" ? this.postgres : this.sheets;
  }

  getLedger(): Promise<LoanLedger> { return this.repository().getLedger(); }
  create(input: LoanEntryInput): Promise<void> { return this.repository().create(input); }
  update(input: LoanEntryMutation): Promise<void> { return this.repository().update(input); }
  delete(input: { id: number; fingerprint: string }): Promise<void> { return this.repository().delete(input); }
}

export const loansRepository: LoansRepository = new ConfiguredLoansRepository();
