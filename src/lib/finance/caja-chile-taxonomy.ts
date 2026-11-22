/**
 * Vocabulario que guía la interfaz de Caja Chile. La base de datos es la fuente
 * de verdad; esta lista documenta los slugs que se siembran en la migración 003.
 */
export const CAJA_CHILE_MOVEMENT_KINDS = [
  "income",
  "expense",
  "transfer",
  "adjustment",
] as const;

export const CAJA_CHILE_MONEY_SCOPES = ["personal", "work", "shared"] as const;

export type CajaChileMovementKind = (typeof CAJA_CHILE_MOVEMENT_KINDS)[number];
export type CajaChileMoneyScope = (typeof CAJA_CHILE_MONEY_SCOPES)[number];

export type CajaChileCategorySeed = {
  slug: string;
  name: string;
  entryKind: Extract<CajaChileMovementKind, "income" | "expense">;
  groupName: string;
  moneyScope: CajaChileMoneyScope;
};

export const CAJA_CHILE_CATEGORY_SEEDS: CajaChileCategorySeed[] = [
  { slug: "salary", name: "Sueldo", entryKind: "income", groupName: "Ingresos", moneyScope: "personal" },
  { slug: "fees-clients", name: "Honorarios y clientes", entryKind: "income", groupName: "Ingresos", moneyScope: "work" },
  { slug: "sales", name: "Ventas", entryKind: "income", groupName: "Ingresos", moneyScope: "shared" },
  { slug: "refunds", name: "Reembolsos y devoluciones", entryKind: "income", groupName: "Ingresos", moneyScope: "shared" },
  { slug: "investment-income", name: "Dividendos e intereses", entryKind: "income", groupName: "Ingresos", moneyScope: "shared" },
  { slug: "other-income", name: "Otros ingresos", entryKind: "income", groupName: "Ingresos", moneyScope: "shared" },
  { slug: "housing", name: "Vivienda", entryKind: "expense", groupName: "Necesidades", moneyScope: "personal" },
  { slug: "utilities", name: "Servicios del hogar", entryKind: "expense", groupName: "Necesidades", moneyScope: "personal" },
  { slug: "groceries", name: "Supermercado", entryKind: "expense", groupName: "Necesidades", moneyScope: "personal" },
  { slug: "dining", name: "Restaurantes y delivery", entryKind: "expense", groupName: "Estilo de vida", moneyScope: "personal" },
  { slug: "transport", name: "Transporte", entryKind: "expense", groupName: "Necesidades", moneyScope: "personal" },
  { slug: "vehicle", name: "Auto y mantenimiento", entryKind: "expense", groupName: "Necesidades", moneyScope: "personal" },
  { slug: "health", name: "Salud y cuidado personal", entryKind: "expense", groupName: "Necesidades", moneyScope: "personal" },
  { slug: "education", name: "Educación", entryKind: "expense", groupName: "Crecimiento", moneyScope: "shared" },
  { slug: "technology", name: "Tecnología y suscripciones", entryKind: "expense", groupName: "Estilo de vida", moneyScope: "shared" },
  { slug: "home-personal", name: "Hogar y compras personales", entryKind: "expense", groupName: "Estilo de vida", moneyScope: "personal" },
  { slug: "entertainment", name: "Ocio y entretenimiento", entryKind: "expense", groupName: "Estilo de vida", moneyScope: "personal" },
  { slug: "travel", name: "Viajes", entryKind: "expense", groupName: "Estilo de vida", moneyScope: "personal" },
  { slug: "work-expense", name: "Gasto de trabajo", entryKind: "expense", groupName: "Trabajo", moneyScope: "work" },
  { slug: "debt-fees", name: "Intereses y comisiones", entryKind: "expense", groupName: "Obligaciones", moneyScope: "shared" },
  { slug: "taxes", name: "Impuestos y trámites", entryKind: "expense", groupName: "Obligaciones", moneyScope: "shared" },
  { slug: "gifts", name: "Regalos y donaciones", entryKind: "expense", groupName: "Estilo de vida", moneyScope: "shared" },
  { slug: "other-expense", name: "Otros gastos", entryKind: "expense", groupName: "Otros", moneyScope: "shared" },
];
