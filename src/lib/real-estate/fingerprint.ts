import { rowFingerprint } from "@/lib/utils";
import type { RealEstatePayment } from "./types";

export function realEstatePaymentFingerprint(payment: RealEstatePayment): string {
  return rowFingerprint([
    String(payment.id),
    String(payment.installmentId),
    payment.paidOn,
    String(payment.amount),
    payment.paymentMethod,
    payment.walletId === null ? "" : String(payment.walletId),
    payment.affectsCash ? "1" : "0",
    payment.reference,
    payment.notes,
  ]);
}
