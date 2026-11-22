/**
 * Tipos del dominio financiero.
 *
 * No contienen detalles de Google Sheets ni de una base de datos. Mantener este
 * contrato estable permite cambiar el proveedor de datos sin reescribir las
 * pantallas ni la lógica de negocio.
 */

export type CashAccount = "chile" | "colombia";
export type Currency = "CLP" | "COP" | "USD";
export type CashWalletType = "bank" | "cash";
export type CashDataSource = "sheets" | "postgres";

/** Metadata de concurrencia de un proveedor tabular, opcional para otros proveedores. */
export interface SourceRecord {
  rowIndex?: number;
  rawRow?: string[];
}

export interface CashTransaction extends SourceRecord {
  fecha: string;
  categoria: string;
  descripcion: string;
  ingreso: number;
  gasto: number;
  categoryId?: number;
  movementKind?: "income" | "expense" | "transfer" | "adjustment";
  moneyScope?: "personal" | "work" | "shared";
  merchant?: string;
  notes?: string;
  isRecurring?: boolean;
  walletId?: number;
  walletSlug?: string;
  walletName?: string;
  walletType?: CashWalletType;
}

export interface CashWallet {
  id: number;
  slug: string;
  name: string;
  walletType: CashWalletType;
  openingBalance: number;
  openingOn: string;
  isActive: boolean;
}

export interface CashWalletBalance extends CashWallet {
  balance: number;
  movementNet: number;
}

export interface MonthlySummary {
  month: string;
  ingresos: number;
  gastos: number;
  saldo: number;
}

export interface CashLedgerBase {
  transactions: CashTransaction[];
  summary: MonthlySummary[];
  dataSource?: CashDataSource;
}

export interface ChileCashLedger extends CashLedgerBase {
  account: "chile";
  currency: "CLP";
}

export interface ColombiaCashLedger extends CashLedgerBase {
  account: "colombia";
  currency: "COP";
  wallets: CashWallet[];
  walletBalances: CashWalletBalance[];
  openingBalance: number | null;
  availableBalance: number | null;
  balanceAsOf: string | null;
  investmentSummary: {
    totalInvertido: number;
    recuperado: number;
    saldoPorRecuperar: number;
    porcentajeRecuperacion: number;
  };
  remesaDetalle: { motivo: string; valor: number }[];
}

export type CashLedger = ChileCashLedger | ColombiaCashLedger;
