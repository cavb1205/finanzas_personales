import type { PoolClient } from "pg";
import { getDatabasePool } from "@/lib/db";
import { rowFingerprint } from "@/lib/utils";
import type {
  CashAccount,
  CashLedger,
  CashTransaction,
  CashWallet,
  CashWalletBalance,
  ChileCashLedger,
  ColombiaCashLedger,
  MonthlySummary,
} from "@/lib/finance/types";
import type {
  CashLedgerRepository,
  CategorizedCashTransactionInput,
} from "@/lib/finance/cash-ledger-repository";

type DatabaseCashTransaction = {
  id: string;
  // node-postgres puede entregar DATE como texto o como Date según el runtime.
  occurred_on: string | Date;
  flow_type: "income" | "expense";
  movement_kind: "income" | "expense" | "transfer" | "adjustment";
  category: string;
  category_id: string | null;
  money_scope: "personal" | "work" | "shared";
  description: string;
  merchant: string | null;
  notes: string | null;
  is_recurring: boolean;
  amount: string;
  wallet_id: string | null;
  wallet_slug: string | null;
  wallet_name: string | null;
  wallet_type: "bank" | "cash" | null;
};

type DatabaseCashWallet = {
  id: string;
  slug: string;
  name: string;
  wallet_type: "bank" | "cash";
  opening_balance: string;
  opening_on: string | Date;
  is_active: boolean;
};

const ACCOUNT_SLUG: Record<CashAccount, string> = {
  chile: "caja-chile",
  colombia: "caja-colombia",
};

function normalizeCategory(category: string): string {
  const normalized = category
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

  if (normalized === "ingreso") return "Ingreso";
  if (normalized === "gasto") return "Gasto";
  if (normalized === "prestamo") return "Préstamo";
  if (normalized === "inversion") return "Inversión";
  return category.trim() || "Sin categoría";
}

function toIsoDate(fecha: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return fecha;
  const match = fecha.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (!match) throw new Error("Formato de fecha no válido");
  const [, day, month, year] = match;
  return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
}

function toDisplayDate(value: string | Date): string {
  const isoDate =
    value instanceof Date
      ? value.toISOString().slice(0, 10)
      : value.slice(0, 10);
  const [year, month, day] = isoDate.slice(0, 10).split("-");
  return `${day}/${month}/${year}`;
}

function toTransaction(row: DatabaseCashTransaction): CashTransaction {
  const amount = Number(row.amount);
  const transaction: CashTransaction = {
    fecha: toDisplayDate(row.occurred_on),
    categoria: normalizeCategory(row.category),
    descripcion: row.description,
    ingreso: row.flow_type === "income" ? amount : 0,
    gasto: row.flow_type === "expense" ? amount : 0,
    categoryId: row.category_id ? Number(row.category_id) : undefined,
    movementKind: row.movement_kind,
    moneyScope: row.money_scope,
    merchant: row.merchant ?? undefined,
    notes: row.notes ?? undefined,
    isRecurring: row.is_recurring,
    walletId: row.wallet_id ? Number(row.wallet_id) : undefined,
    walletSlug: row.wallet_slug ?? undefined,
    walletName: row.wallet_name ?? undefined,
    walletType: row.wallet_type ?? undefined,
    rowIndex: Number(row.id),
  };

  transaction.rawRow = [
    transaction.fecha,
    transaction.categoria,
    transaction.descripcion,
    transaction.ingreso > 0 ? String(transaction.ingreso) : "",
    transaction.gasto > 0 ? String(transaction.gasto) : "",
  ];
  return transaction;
}

function buildMonthlySummary(
  transactions: CashTransaction[],
  locale: "es-CL" | "es-CO"
): MonthlySummary[] {
  const byMonth = new Map<string, { ingresos: number; gastos: number }>();

  for (const transaction of transactions) {
    const isoDate = toIsoDate(transaction.fecha);
    const monthKey = isoDate.slice(0, 7);
    const total = byMonth.get(monthKey) ?? { ingresos: 0, gastos: 0 };
    total.ingresos += transaction.ingreso;
    total.gastos += transaction.gasto;
    byMonth.set(monthKey, total);
  }

  return Array.from(byMonth.entries())
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([monthKey, total]) => {
      const [year, month] = monthKey.split("-");
      return {
        month: new Date(Number(year), Number(month) - 1, 1).toLocaleDateString(locale, {
          month: "long",
          year: "numeric",
        }),
        ingresos: total.ingresos,
        gastos: total.gastos,
        saldo: total.ingresos - total.gastos,
      };
    });
}

function toWallet(row: DatabaseCashWallet): CashWallet {
  return {
    id: Number(row.id),
    slug: row.slug,
    name: row.name,
    walletType: row.wallet_type,
    openingBalance: Number(row.opening_balance),
    openingOn: typeof row.opening_on === "string"
      ? row.opening_on.slice(0, 10)
      : row.opening_on.toISOString().slice(0, 10),
    isActive: row.is_active,
  };
}

function buildWalletBalances(
  wallets: CashWallet[],
  transactions: CashTransaction[]
): CashWalletBalance[] {
  return wallets.map((wallet) => {
    const movementNet = transactions.reduce((total, transaction) => {
      if (transaction.walletId !== wallet.id) return total;
      const occurredOn = toIsoDate(transaction.fecha);
      if (occurredOn < wallet.openingOn) return total;
      return total + transaction.ingreso - transaction.gasto;
    }, 0);

    return {
      ...wallet,
      movementNet,
      balance: wallet.openingBalance + movementNet,
    };
  });
}

async function resolveWalletId(
  client: PoolClient,
  account: CashAccount,
  walletSlug: CategorizedCashTransactionInput["walletSlug"]
): Promise<number | null> {
  if (account !== "colombia") return null;
  const result = await client.query<{ id: string }>(
    `SELECT wallet.id
     FROM cash_wallets AS wallet
     INNER JOIN accounts AS account ON account.id = wallet.account_id
     WHERE account.slug = $1 AND wallet.slug = $2 AND wallet.is_active = TRUE`,
    [ACCOUNT_SLUG[account], walletSlug ?? "bank"]
  );
  if (!result.rows[0]) {
    throw new Error("La cuenta de Caja Colombia no está configurada");
  }
  return Number(result.rows[0].id);
}

async function resolveCategoryId(
  client: PoolClient,
  account: CashAccount,
  category: string,
  entryFlowType: "income" | "expense",
  explicitCategoryId?: number
): Promise<number | null> {
  if (explicitCategoryId) return explicitCategoryId;
  if (account !== "colombia") return null;

  const result = await client.query<{ id: string }>(
    `SELECT id
     FROM cash_categories
     WHERE country_code = 'CO' AND entry_kind = $1
       AND lower(name) = lower($2) AND is_active = TRUE
     LIMIT 1`,
    [entryFlowType, category]
  );
  return result.rows[0] ? Number(result.rows[0].id) : null;
}

async function insertTransactionEntries(
  client: PoolClient,
  account: CashAccount,
  transaction: CategorizedCashTransactionInput
): Promise<void> {
  const entries: Array<{ flowType: "income" | "expense"; amount: number }> = [
    { flowType: "income" as const, amount: transaction.ingreso },
    { flowType: "expense" as const, amount: transaction.gasto },
  ].filter((entry) => entry.amount > 0);

  if (entries.length !== 1) {
    throw new Error("Un movimiento debe ser exactamente un ingreso o un egreso");
  }

  const occurredOn = toIsoDate(transaction.fecha);
  const walletId = await resolveWalletId(client, account, transaction.walletSlug);
  for (const entry of entries) {
    const categoryId = await resolveCategoryId(
      client,
      account,
      transaction.categoria,
      entry.flowType,
      transaction.categoryId
    );
    await client.query(
      `INSERT INTO cash_transactions
        (account_id, occurred_on, flow_type, movement_kind, category, category_id,
         money_scope, description, merchant, notes, is_recurring, needs_category_review,
         amount, wallet_id)
       SELECT id, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14
       FROM accounts
       WHERE slug = $1`,
      [
        ACCOUNT_SLUG[account],
        occurredOn,
        entry.flowType,
        transaction.movementKind ?? entry.flowType,
        transaction.categoria,
        categoryId,
        transaction.moneyScope ?? "personal",
        transaction.descripcion,
        transaction.merchant?.trim() || null,
        transaction.notes?.trim() || null,
        transaction.isRecurring ?? false,
        transaction.needsCategoryReview ?? true,
        entry.amount,
        walletId,
      ]
    );
  }
}

/** Proveedor PostgreSQL para las cajas. Se activa con FINANCE_DATA_SOURCE=postgres. */
export class PostgresCashLedgerRepository implements CashLedgerRepository {
  async getCashLedger(account: "chile"): Promise<ChileCashLedger>;
  async getCashLedger(account: "colombia"): Promise<ColombiaCashLedger>;
  async getCashLedger(account: CashAccount): Promise<CashLedger>;
  async getCashLedger(account: CashAccount): Promise<CashLedger> {
    const transactionQuery = getDatabasePool().query<DatabaseCashTransaction>(
      `SELECT transaction.id, transaction.occurred_on, transaction.flow_type,
              transaction.movement_kind, transaction.category, transaction.category_id,
              transaction.money_scope, transaction.description, transaction.merchant,
              transaction.notes, transaction.is_recurring, transaction.amount,
              transaction.wallet_id, wallet.slug AS wallet_slug,
              wallet.name AS wallet_name, wallet.wallet_type
       FROM cash_transactions AS transaction
       INNER JOIN accounts ON accounts.id = transaction.account_id
       LEFT JOIN cash_wallets AS wallet ON wallet.id = transaction.wallet_id
       WHERE accounts.slug = $1
       ORDER BY transaction.occurred_on DESC, transaction.id DESC`,
      [ACCOUNT_SLUG[account]]
    );
    const walletQuery = account === "colombia"
      ? getDatabasePool().query<DatabaseCashWallet>(
          `SELECT wallet.id, wallet.slug, wallet.name, wallet.wallet_type,
                  wallet.opening_balance, wallet.opening_on, wallet.is_active
           FROM cash_wallets AS wallet
           INNER JOIN accounts AS account ON account.id = wallet.account_id
           WHERE account.slug = $1 AND wallet.is_active = TRUE
           ORDER BY CASE wallet.wallet_type WHEN 'bank' THEN 1 ELSE 2 END, wallet.id`,
          [ACCOUNT_SLUG[account]]
        )
      : Promise.resolve({ rows: [] as DatabaseCashWallet[] });
    const [{ rows }, { rows: walletRows }] = await Promise.all([transactionQuery, walletQuery]);
    const transactions = rows.map(toTransaction);
    const summary = buildMonthlySummary(
      transactions,
      account === "chile" ? "es-CL" : "es-CO"
    );

    if (account === "chile") {
      return { account, currency: "CLP", transactions, summary, dataSource: "postgres" };
    }

    return {
      account,
      currency: "COP",
      transactions,
      summary,
      dataSource: "postgres",
      wallets: walletRows.map(toWallet),
      walletBalances: buildWalletBalances(walletRows.map(toWallet), transactions),
      openingBalance: walletRows.reduce((total, wallet) => total + Number(wallet.opening_balance), 0),
      availableBalance: buildWalletBalances(walletRows.map(toWallet), transactions)
        .reduce((total, wallet) => total + wallet.balance, 0),
      balanceAsOf: new Date().toISOString().slice(0, 10),
      investmentSummary: {
        totalInvertido: 0,
        recuperado: 0,
        saldoPorRecuperar: 0,
        porcentajeRecuperacion: 0,
      },
      remesaDetalle: [],
    };
  }

  async createCashTransaction(
    account: CashAccount,
    transaction: CategorizedCashTransactionInput
  ): Promise<void> {
    const client = await getDatabasePool().connect();
    try {
      await client.query("BEGIN");
      await insertTransactionEntries(client, account, transaction);
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  async updateCashTransaction(
    account: CashAccount,
    transaction: CategorizedCashTransactionInput & { rowIndex: number; fingerprint: string }
  ): Promise<void> {
    const client = await getDatabasePool().connect();
    try {
      await client.query("BEGIN");
      const current = await client.query<DatabaseCashTransaction>(
        `SELECT transaction.id, transaction.occurred_on, transaction.flow_type,
                transaction.movement_kind, transaction.category, transaction.category_id,
                transaction.money_scope, transaction.description, transaction.merchant,
                transaction.notes, transaction.is_recurring, transaction.amount,
                transaction.wallet_id, wallet.slug AS wallet_slug,
                wallet.name AS wallet_name, wallet.wallet_type
         FROM cash_transactions AS transaction
         INNER JOIN accounts ON accounts.id = transaction.account_id
         LEFT JOIN cash_wallets AS wallet ON wallet.id = transaction.wallet_id
         WHERE transaction.id = $1 AND accounts.slug = $2
         FOR UPDATE OF transaction`,
        [transaction.rowIndex, ACCOUNT_SLUG[account]]
      );
      const currentRow = current.rows[0];
      if (!currentRow) throw new Error("El movimiento ya no existe");

      const currentTransaction = toTransaction(currentRow);
      if (rowFingerprint(currentTransaction.rawRow ?? []) !== transaction.fingerprint) {
        throw new Error("El movimiento fue modificado externamente. Recarga la página e intenta de nuevo.");
      }

      await client.query("DELETE FROM cash_transactions WHERE id = $1", [transaction.rowIndex]);
      await insertTransactionEntries(client, account, transaction);
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  async deleteCashTransaction(
    account: CashAccount,
    mutation: { rowIndex: number; fingerprint: string }
  ): Promise<void> {
    const client = await getDatabasePool().connect();
    try {
      await client.query("BEGIN");
      const current = await client.query<DatabaseCashTransaction>(
        `SELECT transaction.id, transaction.occurred_on, transaction.flow_type,
                transaction.movement_kind, transaction.category, transaction.category_id,
                transaction.money_scope, transaction.description, transaction.merchant,
                transaction.notes, transaction.is_recurring, transaction.amount,
                transaction.wallet_id, wallet.slug AS wallet_slug,
                wallet.name AS wallet_name, wallet.wallet_type
         FROM cash_transactions AS transaction
         INNER JOIN accounts ON accounts.id = transaction.account_id
         LEFT JOIN cash_wallets AS wallet ON wallet.id = transaction.wallet_id
         WHERE transaction.id = $1 AND accounts.slug = $2
         FOR UPDATE OF transaction`,
        [mutation.rowIndex, ACCOUNT_SLUG[account]]
      );
      const currentRow = current.rows[0];
      if (!currentRow) throw new Error("El movimiento ya no existe");

      const currentTransaction = toTransaction(currentRow);
      if (rowFingerprint(currentTransaction.rawRow ?? []) !== mutation.fingerprint) {
        throw new Error("El movimiento fue modificado externamente. Recarga la página e intenta de nuevo.");
      }

      await client.query("DELETE FROM cash_transactions WHERE id = $1", [mutation.rowIndex]);
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
}
