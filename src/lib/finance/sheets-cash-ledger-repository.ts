import {
  appendRow,
  deleteRow,
  updateRow,
  verifyRow,
} from "@/lib/sheets-write";
import { getCajaChile, getCajaColombia } from "@/lib/sheets";
import type {
  CashAccount,
  CashLedger,
  CashWallet,
  ChileCashLedger,
  ColombiaCashLedger,
} from "@/lib/finance/types";
import type {
  CashLedgerRepository,
  CategorizedCashTransactionInput,
} from "@/lib/finance/cash-ledger-repository";

const SHEET_BY_ACCOUNT: Record<CashAccount, string> = {
  chile: "CAJA CHILE",
  colombia: "CAJA COLOMBIA",
};

const SHEETS_COLOMBIA_WALLETS: CashWallet[] = [
  {
    id: 0,
    slug: "bank",
    name: "Cuenta bancaria",
    walletType: "bank",
    openingBalance: 0,
    openingOn: "",
    isActive: true,
  },
  {
    id: 0,
    slug: "cash",
    name: "Efectivo",
    walletType: "cash",
    openingBalance: 0,
    openingOn: "",
    isActive: true,
  },
];

function transactionToSheetRow(data: CategorizedCashTransactionInput): string[] {
  return [
    data.fecha,
    data.categoria,
    data.descripcion,
    data.ingreso > 0 ? String(data.ingreso) : "",
    data.gasto > 0 ? String(data.gasto) : "",
  ];
}

/** Adaptador temporal. Google Sheets continúa siendo la fuente actual de datos. */
export class SheetsCashLedgerRepository implements CashLedgerRepository {
  async getCashLedger(account: "chile"): Promise<ChileCashLedger>;
  async getCashLedger(account: "colombia"): Promise<ColombiaCashLedger>;
  async getCashLedger(account: CashAccount): Promise<CashLedger>;
  async getCashLedger(account: CashAccount): Promise<CashLedger> {
    if (account === "chile") {
      const ledger = await getCajaChile();
      return { ...ledger, account, currency: "CLP", dataSource: "sheets" };
    }

    const ledger = await getCajaColombia();
    return {
      ...ledger,
      account,
      currency: "COP",
      dataSource: "sheets",
      wallets: SHEETS_COLOMBIA_WALLETS,
      walletBalances: SHEETS_COLOMBIA_WALLETS.map((wallet) => ({
        ...wallet,
        balance: 0,
        movementNet: 0,
      })),
      openingBalance: null,
      availableBalance: null,
      balanceAsOf: null,
    };
  }

  async createCashTransaction(
    account: CashAccount,
    transaction: CategorizedCashTransactionInput
  ): Promise<void> {
    await appendRow(SHEET_BY_ACCOUNT[account], transactionToSheetRow(transaction));
  }

  async updateCashTransaction(
    account: CashAccount,
    transaction: CategorizedCashTransactionInput & { rowIndex: number; fingerprint: string }
  ): Promise<void> {
    await verifyRow(SHEET_BY_ACCOUNT[account], transaction.rowIndex, transaction.fingerprint);
    await updateRow(
      SHEET_BY_ACCOUNT[account],
      transaction.rowIndex,
      transactionToSheetRow(transaction)
    );
  }

  async deleteCashTransaction(
    account: CashAccount,
    mutation: { rowIndex: number; fingerprint: string }
  ): Promise<void> {
    await verifyRow(SHEET_BY_ACCOUNT[account], mutation.rowIndex, mutation.fingerprint);
    await deleteRow(SHEET_BY_ACCOUNT[account], mutation.rowIndex);
  }
}
