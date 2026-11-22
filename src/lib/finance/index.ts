import type { CashLedgerRepository } from "@/lib/finance/cash-ledger-repository";
import type { CajaTransactionInput } from "@/lib/schemas";
import type {
  CashAccount,
  CashLedger,
  ChileCashLedger,
  ColombiaCashLedger,
} from "@/lib/finance/types";
import { PostgresCashLedgerRepository } from "@/lib/finance/postgres-cash-ledger-repository";
import { SheetsCashLedgerRepository } from "@/lib/finance/sheets-cash-ledger-repository";

export type { CashLedgerRepository } from "@/lib/finance/cash-ledger-repository";
export type * from "@/lib/finance/types";
export { FINANCE_DATA_CACHE_TAG } from "@/lib/finance/cache";

function getProviderName(account: CashAccount): "sheets" | "postgres" {
  const accountSetting =
    account === "chile"
      ? process.env.CASH_CHILE_DATA_SOURCE
      : process.env.CASH_COLOMBIA_DATA_SOURCE;
  const provider = accountSetting ?? process.env.FINANCE_DATA_SOURCE ?? "sheets";

  if (provider === "sheets" || provider === "postgres") return provider;
  throw new Error(`${accountSetting ? "CASH_*_DATA_SOURCE" : "FINANCE_DATA_SOURCE"} debe ser 'sheets' o 'postgres'`);
}

/** Permite mover una caja por vez, manteniendo las demás en su proveedor actual. */
class ConfiguredCashLedgerRepository implements CashLedgerRepository {
  private readonly sheets = new SheetsCashLedgerRepository();
  private readonly postgres = new PostgresCashLedgerRepository();

  private repositoryFor(account: CashAccount): CashLedgerRepository {
    return getProviderName(account) === "postgres" ? this.postgres : this.sheets;
  }

  getCashLedger(account: "chile"): Promise<ChileCashLedger>;
  getCashLedger(account: "colombia"): Promise<ColombiaCashLedger>;
  getCashLedger(account: CashAccount): Promise<CashLedger>;
  getCashLedger(account: CashAccount): Promise<CashLedger> {
    return this.repositoryFor(account).getCashLedger(account);
  }

  createCashTransaction(account: CashAccount, transaction: CajaTransactionInput): Promise<void> {
    return this.repositoryFor(account).createCashTransaction(account, transaction);
  }

  updateCashTransaction(
    account: CashAccount,
    transaction: CajaTransactionInput & { rowIndex: number; fingerprint: string }
  ): Promise<void> {
    return this.repositoryFor(account).updateCashTransaction(account, transaction);
  }

  deleteCashTransaction(
    account: CashAccount,
    mutation: { rowIndex: number; fingerprint: string }
  ): Promise<void> {
    return this.repositoryFor(account).deleteCashTransaction(account, mutation);
  }
}

export const cashLedgerRepository: CashLedgerRepository = new ConfiguredCashLedgerRepository();
