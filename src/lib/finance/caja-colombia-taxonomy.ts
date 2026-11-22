export type CajaColombiaMovementKind = "income" | "expense";

export const CAJA_COLOMBIA_WALLETS = [
  { slug: "bank", label: "Cuenta bancaria", detail: "Disponible en banco", icon: "bank" },
  { slug: "cash", label: "Efectivo", detail: "Dinero físico", icon: "cash" },
] as const;

export const CAJA_COLOMBIA_CATEGORIES = [
  { slug: "loan-payment-received", name: "Abono de préstamo recibido", kind: "income", group: "Préstamos" },
  { slug: "remittance-received", name: "Remesa recibida", kind: "income", group: "Transferencias" },
  { slug: "other-income", name: "Otros ingresos", kind: "income", group: "Ingresos" },
  { slug: "loan-disbursed", name: "Préstamo entregado", kind: "expense", group: "Préstamos" },
  { slug: "remittance-sent", name: "Remesa enviada", kind: "expense", group: "Transferencias" },
  { slug: "personal-expense", name: "Gasto personal", kind: "expense", group: "Gastos" },
  { slug: "work-expense", name: "Gasto de trabajo", kind: "expense", group: "Gastos" },
  { slug: "cash-adjustment-out", name: "Ajuste de saldo (salida)", kind: "expense", group: "Ajustes" },
  { slug: "other-expense", name: "Otros egresos", kind: "expense", group: "Gastos" },
] as const;

export type CajaColombiaCategorySlug = (typeof CAJA_COLOMBIA_CATEGORIES)[number]["slug"];

export function categoryForSlug(slug: string) {
  return CAJA_COLOMBIA_CATEGORIES.find((category) => category.slug === slug);
}

