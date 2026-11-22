import type { CajaTransactionInput } from "@/lib/schemas";
import type {
  CashAccount,
  CashLedger,
  ChileCashLedger,
  ColombiaCashLedger,
} from "@/lib/finance/types";

export type CashTransactionMutation = CajaTransactionInput & {
  rowIndex?: number;
  fingerprint?: string;
};

/** Campos que sólo persiste el proveedor PostgreSQL durante la transición. */
export type CategorizedCashTransactionInput = Omit<CajaTransactionInput, "categoria"> & {
  categoria: string;
  categoryId?: number;
  movementKind?: "income" | "expense" | "transfer" | "adjustment";
  moneyScope?: "personal" | "work" | "shared";
  merchant?: string;
  notes?: string;
  isRecurring?: boolean;
  needsCategoryReview?: boolean;
  /** Cuenta de Caja Colombia: bank o cash. Se ignora para Caja Chile. */
  walletSlug?: "bank" | "cash";
};

/**
 * Puerto de datos para las cajas. Las páginas y APIs dependen de este contrato,
 * no de Google Sheets. El siguiente proveedor podrá ser PostgreSQL sin cambiar
 * sus consumidores.
 */
export interface CashLedgerRepository {
  getCashLedger(account: "chile"): Promise<ChileCashLedger>;
  getCashLedger(account: "colombia"): Promise<ColombiaCashLedger>;
  getCashLedger(account: CashAccount): Promise<CashLedger>;
  createCashTransaction(
    account: CashAccount,
    transaction: CategorizedCashTransactionInput
  ): Promise<void>;
  updateCashTransaction(
    account: CashAccount,
    transaction: Required<Pick<CashTransactionMutation, "rowIndex" | "fingerprint">> &
      CategorizedCashTransactionInput
  ): Promise<void>;
  deleteCashTransaction(
    account: CashAccount,
    mutation: Required<Pick<CashTransactionMutation, "rowIndex" | "fingerprint">>
  ): Promise<void>;
}
