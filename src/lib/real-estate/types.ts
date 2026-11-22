import type { SourceRecord } from "@/lib/finance/types";

export type RealEstateProjectStatus =
  | "reserved"
  | "under_construction"
  | "ready_for_deed"
  | "delivered"
  | "cancelled";

export type RealEstateInstallmentStatus = "pending" | "partial" | "paid" | "overdue" | "cancelled";
export type RealEstatePaymentMethod = "pse" | "transfer" | "cash" | "other";

export interface RealEstateProject {
  id: number;
  slug: string;
  name: string;
  countryCode: string;
  currencyCode: string;
  city: string;
  tower: string;
  unit: string;
  status: RealEstateProjectStatus;
  areaArchitectural: number | null;
  areaPrivate: number | null;
  estimatedTotalPrice: number;
  initialTarget: number;
  separationAmount: number;
  mortgageEstimate: number;
  initialPercentage: number;
  ownershipPercentage: number;
  developer: string;
  fiduciary: string;
  reservedOn: string | null;
  contractSignedOn: string | null;
  estimatedDeedOn: string | null;
  estimatedDeliveryOn: string | null;
  notes: string;
}

export interface RealEstateInstallment {
  id: number;
  number: number;
  label: string;
  type: "separation" | "down_payment" | "other";
  dueOn: string;
  scheduledAmount: number;
  paidAmount: number;
  remainingAmount: number;
  status: RealEstateInstallmentStatus;
  notes: string;
}

export interface RealEstateWallet {
  id: number;
  name: string;
  type: "bank" | "cash";
  balance: number;
}

export interface RealEstatePayment extends SourceRecord {
  id: number;
  projectId: number;
  installmentId: number;
  installmentLabel: string;
  paidOn: string;
  amount: number;
  paymentMethod: RealEstatePaymentMethod;
  walletId: number | null;
  walletName: string | null;
  affectsCash: boolean;
  reference: string;
  notes: string;
}

export interface RealEstateMilestone {
  id: number;
  key: string;
  label: string;
  status: "pending" | "in_progress" | "completed";
  occurredOn: string | null;
  sortOrder: number;
  notes: string;
}

export interface RealEstateDocument {
  id: number;
  type: "plan" | "receipt" | "contract" | "other";
  name: string;
  issuedOn: string | null;
  notes: string;
}

export interface RealEstateOverview {
  project: RealEstateProject;
  installments: RealEstateInstallment[];
  payments: RealEstatePayment[];
  milestones: RealEstateMilestone[];
  documents: RealEstateDocument[];
  wallets: RealEstateWallet[];
  totalScheduledInitial: number;
  totalPaid: number;
  remainingInitial: number;
  progressInitial: number;
  overdueAmount: number;
  upcoming30Amount: number;
  nextInstallment: RealEstateInstallment | null;
  asOf: string;
}

export interface RealEstatePaymentInput {
  installmentId: number;
  paidOn: string;
  amount: number;
  paymentMethod: RealEstatePaymentMethod;
  walletId?: number;
  affectsCash: boolean;
  reference: string;
  notes: string;
}

export interface RealEstatePaymentMutation extends RealEstatePaymentInput {
  id: number;
  fingerprint: string;
}

