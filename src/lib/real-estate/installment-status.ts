import type { RealEstateInstallmentStatus } from "@/lib/real-estate/types";

export type InstallmentStatusInput = {
  scheduledAmount: number;
  paidAmount: number;
  isCancelled: boolean;
  /** Fecha de vencimiento en ISO (YYYY-MM-DD). */
  dueOn: string;
  /** Hoy en ISO (YYYY-MM-DD), en la zona horaria del proyecto. */
  today: string;
};

/**
 * Estado de una cuota del inmueble.
 * Una cuota con saldo cuya fecha ya pasó está vencida, tenga o no abonos parciales:
 * su saldo pendiente debe contar en `overdueAmount`. Si no ha vencido, es parcial
 * cuando tiene abonos y pendiente cuando no.
 */
export function installmentStatus(input: InstallmentStatusInput): RealEstateInstallmentStatus {
  if (input.isCancelled) return "cancelled";
  const remaining = Math.max(input.scheduledAmount - input.paidAmount, 0);
  if (remaining <= 0) return "paid";
  if (input.dueOn < input.today) return "overdue";
  return input.paidAmount > 0 ? "partial" : "pending";
}
