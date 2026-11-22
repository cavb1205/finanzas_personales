export type LoanDirection = "receivable" | "payable";
export type LoanEntryType = "loan" | "payment";

export interface LoanPersonOption {
  id: number;
  name: string;
}

export interface LoanEntry {
  id: number;
  personId?: number;
  fecha: string;
  persona: string;
  direction: LoanDirection;
  entryType: LoanEntryType;
  monto: number;
  moneda: "COP";
  observaciones: string;
  rowIndex: number;
  rawRow: string[];
}

export interface LoanPersonSummary {
  personId: number;
  persona: string;
  direction: LoanDirection;
  totalPrestado: number;
  totalAbonado: number;
  saldoPendiente: number;
  movimientos: number;
}

export interface LoanLedger {
  movimientos: LoanEntry[];
  resumen: LoanPersonSummary[];
  totalPorCobrar: number;
  totalPorPagar: number;
  flujoNeto: number;
  personasActivas: number;
  dataSource: "postgres" | "sheets";
}

export interface LoanEntryInput {
  fecha: string;
  personId?: number;
  persona: string;
  direction: LoanDirection;
  entryType: LoanEntryType;
  monto: number;
  observaciones: string;
}

export interface LoanEntryMutation extends LoanEntryInput {
  id: number;
  fingerprint: string;
}
