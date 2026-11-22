import type { PoolClient } from "pg";
import { getDatabasePool } from "@/lib/db";
import { realEstatePaymentFingerprint } from "./fingerprint";
import { installmentStatus } from "./installment-status";
import type {
  RealEstateDocument,
  RealEstateInstallment,
  RealEstateMilestone,
  RealEstateOverview,
  RealEstatePayment,
  RealEstatePaymentInput,
  RealEstatePaymentMutation,
  RealEstateProject,
  RealEstateWallet,
} from "./types";

type DateValue = string | Date;
type DbProject = Record<string, unknown> & { id: string; slug: string; name: string; status: RealEstateProject["status"] };

function isoDate(value: DateValue | null | undefined): string | null {
  if (!value) return null;
  return value instanceof Date ? value.toISOString().slice(0, 10) : String(value).slice(0, 10);
}

function todayInColombia(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date());
}

function projectFromRow(row: DbProject): RealEstateProject {
  return {
    id: Number(row.id), slug: row.slug, name: row.name,
    countryCode: String(row.country_code), currencyCode: String(row.currency_code),
    city: String(row.city ?? ""), tower: String(row.tower ?? ""), unit: String(row.unit ?? ""), status: row.status,
    areaArchitectural: row.area_architectural === null ? null : Number(row.area_architectural),
    areaPrivate: row.area_private === null ? null : Number(row.area_private),
    estimatedTotalPrice: Number(row.estimated_total_price), initialTarget: Number(row.initial_target),
    separationAmount: Number(row.separation_amount), mortgageEstimate: Number(row.mortgage_estimate),
    initialPercentage: Number(row.initial_percentage), ownershipPercentage: Number(row.ownership_percentage),
    developer: String(row.developer ?? ""), fiduciary: String(row.fiduciary ?? ""),
    reservedOn: isoDate(row.reserved_on as DateValue | null), contractSignedOn: isoDate(row.contract_signed_on as DateValue | null),
    estimatedDeedOn: isoDate(row.estimated_deed_on as DateValue | null), estimatedDeliveryOn: isoDate(row.estimated_delivery_on as DateValue | null),
    notes: String(row.notes ?? ""),
  };
}

function installmentFromRow(row: Record<string, unknown>, today: string): RealEstateInstallment {
  const scheduled = Number(row.scheduled_amount);
  const paid = Number(row.paid_amount ?? 0);
  const remaining = Math.max(scheduled - paid, 0);
  // pg entrega DATE como objeto Date: se normaliza a ISO antes de compararla con `today`.
  const dueOn = isoDate(row.due_on as DateValue)!;
  const status = installmentStatus({ scheduledAmount: scheduled, paidAmount: paid, isCancelled: Boolean(row.is_cancelled), dueOn, today });
  return {
    id: Number(row.id), number: Number(row.installment_number), label: String(row.label),
    type: row.installment_type as RealEstateInstallment["type"], dueOn,
    scheduledAmount: scheduled, paidAmount: paid, remainingAmount: remaining, status, notes: String(row.notes ?? ""),
  };
}

function paymentFromRow(row: Record<string, unknown>): RealEstatePayment {
  const payment: RealEstatePayment = {
    id: Number(row.id), projectId: Number(row.project_id), installmentId: Number(row.installment_id), installmentLabel: String(row.installment_label),
    paidOn: isoDate(row.paid_on as DateValue)!, amount: Number(row.amount), paymentMethod: row.payment_method as RealEstatePayment["paymentMethod"],
    walletId: row.wallet_id === null ? null : Number(row.wallet_id), walletName: row.wallet_name === null ? null : String(row.wallet_name),
    affectsCash: Boolean(row.affects_cash), reference: String(row.reference ?? ""), notes: String(row.notes ?? ""),
  };
  payment.rawRow = [String(payment.id), String(payment.installmentId), payment.paidOn, String(payment.amount), payment.paymentMethod, payment.walletId === null ? "" : String(payment.walletId), payment.affectsCash ? "1" : "0", payment.reference, payment.notes];
  return payment;
}

function toErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "No fue posible guardar el pago";
}

async function lockColombiaWallet(client: PoolClient, walletId: number, paidOn: string): Promise<number> {
  const result = await client.query<{ id: string; opening_balance: string; opening_on: DateValue }>(
    `SELECT wallet.id, wallet.opening_balance, wallet.opening_on
     FROM cash_wallets AS wallet
     INNER JOIN accounts AS account ON account.id = wallet.account_id
     WHERE wallet.id = $1 AND account.slug = 'caja-colombia' AND wallet.is_active = TRUE
     FOR UPDATE`, [walletId]
  );
  const wallet = result.rows[0];
  if (!wallet) throw new Error("La billetera de Caja Colombia no existe o está inactiva");
  const openingOn = isoDate(wallet.opening_on)!;
  if (paidOn < openingOn) throw new Error(`La fecha no puede ser anterior al corte de Caja Colombia (${openingOn}) cuando el pago descuenta saldo.`);
  const balanceResult = await client.query<{ balance: string }>(
    `SELECT ($1::numeric + COALESCE(SUM(CASE WHEN transaction.flow_type = 'income' THEN transaction.amount ELSE -transaction.amount END), 0))::numeric AS balance
     FROM cash_transactions AS transaction
     WHERE transaction.wallet_id = $2 AND transaction.occurred_on >= $3`, [wallet.opening_balance, wallet.id, openingOn]
  );
  const balance = Number(balanceResult.rows[0]?.balance ?? 0);
  return balance;
}

async function categoryId(client: PoolClient): Promise<number> {
  const result = await client.query<{ id: string }>(`SELECT id FROM cash_categories WHERE country_code = 'CO' AND slug = 'real-estate-payment' AND entry_kind = 'expense' AND is_active = TRUE LIMIT 1`);
  if (!result.rows[0]) throw new Error("La categoría Cuota de inmueble no está configurada en Caja Colombia");
  return Number(result.rows[0].id);
}

async function insertCashExpense(client: PoolClient, project: RealEstateProject, installment: RealEstateInstallment, paymentId: number, input: RealEstatePaymentInput): Promise<void> {
  if (!input.affectsCash) return;
  if (!input.walletId) throw new Error("Selecciona la cuenta o efectivo que pagó la cuota");
  const balance = await lockColombiaWallet(client, input.walletId, input.paidOn);
  if (input.amount > balance) throw new Error(`Saldo insuficiente en la billetera seleccionada. Disponible: ${balance.toLocaleString("es-CO")} COP.`);
  const category = await categoryId(client);
  await client.query(
    `INSERT INTO cash_transactions
      (account_id, occurred_on, flow_type, movement_kind, category, category_id, money_scope, description, notes, is_recurring, needs_category_review, amount, wallet_id, real_estate_payment_id)
     SELECT account.id, $1, 'expense', 'expense', 'Cuota de inmueble', $2, 'personal', $3, $4, FALSE, FALSE, $5, $6, $7
     FROM accounts AS account WHERE account.slug = 'caja-colombia'`,
    [input.paidOn, category, `${project.name} · ${installment.label}`, input.notes.trim() || input.reference.trim() || null, input.amount, input.walletId, paymentId]
  );
}

export interface RealEstateRepository {
  getOverview(): Promise<RealEstateOverview | null>;
  createPayment(input: RealEstatePaymentInput): Promise<void>;
  updatePayment(input: RealEstatePaymentMutation): Promise<void>;
  deletePayment(input: { id: number; fingerprint: string }): Promise<void>;
}

class PostgresRealEstateRepository implements RealEstateRepository {
  async getOverview(): Promise<RealEstateOverview | null> {
    const pool = getDatabasePool();
    const projectResult = await pool.query<DbProject>(`SELECT * FROM real_estate_projects WHERE slug = 'fortezza-living-t3-1603' AND status <> 'cancelled' LIMIT 1`);
    const projectRow = projectResult.rows[0];
    if (!projectRow) return null;
    const project = projectFromRow(projectRow);
    const today = todayInColombia();
    const [installmentResult, paymentResult, milestoneResult, documentResult, walletResult] = await Promise.all([
      pool.query(`SELECT installment.*, COALESCE(SUM(payment.amount), 0) AS paid_amount FROM real_estate_installments AS installment LEFT JOIN real_estate_payments AS payment ON payment.installment_id = installment.id WHERE installment.project_id = $1 GROUP BY installment.id ORDER BY installment.due_on, installment.installment_number`, [project.id]),
      pool.query(`SELECT payment.*, installment.label AS installment_label, wallet.name AS wallet_name FROM real_estate_payments AS payment INNER JOIN real_estate_installments AS installment ON installment.id = payment.installment_id LEFT JOIN cash_wallets AS wallet ON wallet.id = payment.wallet_id WHERE payment.project_id = $1 ORDER BY payment.paid_on DESC, payment.id DESC`, [project.id]),
      pool.query(`SELECT * FROM real_estate_milestones WHERE project_id = $1 ORDER BY sort_order, id`, [project.id]),
      pool.query(`SELECT * FROM real_estate_documents WHERE project_id = $1 ORDER BY issued_on DESC NULLS LAST, id`, [project.id]),
      pool.query(`SELECT wallet.id, wallet.name, wallet.wallet_type, wallet.opening_balance, wallet.opening_on, COALESCE(SUM(CASE WHEN transaction.flow_type = 'income' THEN transaction.amount ELSE -transaction.amount END), 0) AS movement_net FROM cash_wallets AS wallet INNER JOIN accounts AS account ON account.id = wallet.account_id LEFT JOIN cash_transactions AS transaction ON transaction.wallet_id = wallet.id AND transaction.occurred_on >= wallet.opening_on WHERE account.slug = 'caja-colombia' AND wallet.is_active = TRUE GROUP BY wallet.id ORDER BY CASE wallet.wallet_type WHEN 'bank' THEN 1 ELSE 2 END, wallet.id`, []),
    ]);
    const installments = installmentResult.rows.map((row) => installmentFromRow(row, today));
    const payments = paymentResult.rows.map(paymentFromRow);
    const totalScheduledInitial = installments.filter((item) => item.type === "separation" || item.type === "down_payment").reduce((sum, item) => sum + item.scheduledAmount, 0);
    const totalPaid = installments.filter((item) => item.type !== "other").reduce((sum, item) => sum + item.paidAmount, 0);
    const nextInstallment = installments.find((item) => ["pending", "partial", "overdue"].includes(item.status)) ?? null;
    const thirtyDays = new Date(`${today}T00:00:00Z`); thirtyDays.setUTCDate(thirtyDays.getUTCDate() + 30);
    const upcoming30Amount = installments.filter((item) => item.status !== "paid" && item.status !== "cancelled" && item.dueOn >= today && item.dueOn <= thirtyDays.toISOString().slice(0, 10)).reduce((sum, item) => sum + item.remainingAmount, 0);
    const overdueAmount = installments.filter((item) => item.status === "overdue").reduce((sum, item) => sum + item.remainingAmount, 0);
    const wallets = walletResult.rows.map((row) => ({ id: Number(row.id), name: String(row.name), type: row.wallet_type as RealEstateWallet["type"], balance: Number(row.opening_balance) + Number(row.movement_net) }));
    return {
      project, installments, payments,
      milestones: milestoneResult.rows.map((row) => ({ id: Number(row.id), key: String(row.milestone_key), label: String(row.label), status: row.status, occurredOn: isoDate(row.occurred_on), sortOrder: Number(row.sort_order), notes: String(row.notes ?? "") })) as RealEstateMilestone[],
      documents: documentResult.rows.map((row) => ({ id: Number(row.id), type: row.document_type, name: String(row.name), issuedOn: isoDate(row.issued_on), notes: String(row.notes ?? "") })) as RealEstateDocument[],
      wallets, totalScheduledInitial, totalPaid, remainingInitial: Math.max(totalScheduledInitial - totalPaid, 0), progressInitial: totalScheduledInitial > 0 ? Math.min(totalPaid / totalScheduledInitial * 100, 100) : 0, overdueAmount, upcoming30Amount, nextInstallment, asOf: today,
    };
  }

  async createPayment(input: RealEstatePaymentInput): Promise<void> {
    const client = await getDatabasePool().connect();
    try {
      await client.query("BEGIN");
      const installmentResult = await client.query<Record<string, unknown>>(`SELECT installment.*, project.name AS project_name FROM real_estate_installments AS installment INNER JOIN real_estate_projects AS project ON project.id = installment.project_id WHERE installment.id = $1 AND project.status <> 'cancelled' FOR UPDATE OF installment`, [input.installmentId]);
      const installmentRow = installmentResult.rows[0]; if (!installmentRow) throw new Error("La cuota seleccionada no existe");
      const scheduled = Number(installmentRow.scheduled_amount); const paidResult = await client.query<{ paid: string }>(`SELECT COALESCE(SUM(amount), 0) AS paid FROM real_estate_payments WHERE installment_id = $1`, [input.installmentId]);
      const remaining = scheduled - Number(paidResult.rows[0]?.paid ?? 0); if (input.amount > remaining) throw new Error(`El pago supera el saldo pendiente de ${remaining.toLocaleString("es-CO")} COP.`);
      const project = { name: String(installmentRow.project_name) } as RealEstateProject; const installment = { label: String(installmentRow.label) } as RealEstateInstallment;
      const inserted = await client.query<{ id: string }>(`INSERT INTO real_estate_payments (project_id, installment_id, paid_on, amount, payment_method, wallet_id, affects_cash, reference, notes) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`, [Number(installmentRow.project_id), input.installmentId, input.paidOn, input.amount, input.paymentMethod, input.affectsCash ? input.walletId : null, input.affectsCash, input.reference.trim(), input.notes.trim()]);
      await insertCashExpense(client, project, installment, Number(inserted.rows[0].id), input);
      await client.query("COMMIT");
    } catch (error) { await client.query("ROLLBACK"); throw new Error(toErrorMessage(error)); } finally { client.release(); }
  }

  async updatePayment(input: RealEstatePaymentMutation): Promise<void> {
    const client = await getDatabasePool().connect();
    try {
      await client.query("BEGIN");
      const currentResult = await client.query<Record<string, unknown>>(`SELECT payment.*, installment.label AS installment_label FROM real_estate_payments AS payment INNER JOIN real_estate_installments AS installment ON installment.id = payment.installment_id WHERE payment.id = $1 FOR UPDATE OF payment`, [input.id]);
      const currentRow = currentResult.rows[0]; if (!currentRow) throw new Error("El pago ya no existe");
      const current = paymentFromRow({ ...currentRow, wallet_name: null }); if (realEstatePaymentFingerprint(current) !== input.fingerprint) throw new Error("El pago fue modificado externamente. Recarga la página e intenta de nuevo.");
      await client.query(`DELETE FROM cash_transactions WHERE real_estate_payment_id = $1`, [input.id]);
      const installmentResult = await client.query<Record<string, unknown>>(`SELECT installment.*, project.name AS project_name FROM real_estate_installments AS installment INNER JOIN real_estate_projects AS project ON project.id = installment.project_id WHERE installment.id = $1 AND project.status <> 'cancelled' FOR UPDATE OF installment`, [input.installmentId]);
      const installmentRow = installmentResult.rows[0]; if (!installmentRow) throw new Error("La cuota seleccionada no existe");
      const paidResult = await client.query<{ paid: string }>(`SELECT COALESCE(SUM(amount), 0) AS paid FROM real_estate_payments WHERE installment_id = $1 AND id <> $2`, [input.installmentId, input.id]);
      const remaining = Number(installmentRow.scheduled_amount) - Number(paidResult.rows[0]?.paid ?? 0); if (input.amount > remaining) throw new Error(`El pago supera el saldo pendiente de ${remaining.toLocaleString("es-CO")} COP.`);
      await client.query(`UPDATE real_estate_payments SET installment_id = $2, paid_on = $3, amount = $4, payment_method = $5, wallet_id = $6, affects_cash = $7, reference = $8, notes = $9, version = version + 1, updated_at = NOW() WHERE id = $1`, [input.id, input.installmentId, input.paidOn, input.amount, input.paymentMethod, input.affectsCash ? input.walletId : null, input.affectsCash, input.reference.trim(), input.notes.trim()]);
      await insertCashExpense(client, { name: String(installmentRow.project_name) } as RealEstateProject, { label: String(installmentRow.label) } as RealEstateInstallment, input.id, input);
      await client.query("COMMIT");
    } catch (error) { await client.query("ROLLBACK"); throw new Error(toErrorMessage(error)); } finally { client.release(); }
  }

  async deletePayment(input: { id: number; fingerprint: string }): Promise<void> {
    const client = await getDatabasePool().connect();
    try {
      await client.query("BEGIN");
      const currentResult = await client.query<Record<string, unknown>>(`SELECT payment.*, installment.label AS installment_label FROM real_estate_payments AS payment INNER JOIN real_estate_installments AS installment ON installment.id = payment.installment_id WHERE payment.id = $1 FOR UPDATE OF payment`, [input.id]);
      const currentRow = currentResult.rows[0]; if (!currentRow) throw new Error("El pago ya no existe");
      if (realEstatePaymentFingerprint(paymentFromRow({ ...currentRow, wallet_name: null })) !== input.fingerprint) throw new Error("El pago fue modificado externamente. Recarga la página e intenta de nuevo.");
      await client.query(`DELETE FROM cash_transactions WHERE real_estate_payment_id = $1`, [input.id]);
      await client.query(`DELETE FROM real_estate_payments WHERE id = $1`, [input.id]);
      await client.query("COMMIT");
    } catch (error) { await client.query("ROLLBACK"); throw new Error(toErrorMessage(error)); } finally { client.release(); }
  }
}

export const realEstateRepository: RealEstateRepository = new PostgresRealEstateRepository();
