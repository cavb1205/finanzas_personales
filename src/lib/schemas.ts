import { z } from "zod";

const dateRegex = /^\d{1,2}\/\d{2}\/\d{4}$/; // DD/MM/YYYY or D/MM/YYYY

/** Schema for Caja Chile / Caja Colombia transactions */
export const cajaTransactionSchema = z
  .object({
    fecha: z.string().regex(dateRegex, "Formato: DD/MM/YYYY"),
    categoria: z.enum(["Ingreso", "Gasto", "Préstamo", "Inversión"], {
      message: "Categoría requerida",
    }),
    descripcion: z.string().min(1, "Descripción requerida").max(200),
    ingreso: z.coerce.number().min(0, "Debe ser >= 0").default(0),
    gasto: z.coerce.number().min(0, "Debe ser >= 0").default(0),
  })
  .refine((d) => d.ingreso > 0 || d.gasto > 0, {
    message: "Ingreso o gasto debe ser mayor a 0",
    path: ["ingreso"],
  });

export type CajaTransactionInput = z.infer<typeof cajaTransactionSchema>;

/** Registro normalizado de Caja Colombia. La cuenta se elige explícitamente. */
export const cajaColombiaCategorizedTransactionSchema = z
  .object({
    fecha: z.string().regex(dateRegex, "Formato: DD/MM/YYYY"),
    movementKind: z.enum(["income", "expense"], {
      message: "Selecciona si es ingreso o egreso",
    }),
    categorySlug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Categoría no válida").max(60),
    walletSlug: z.enum(["bank", "cash"], {
      message: "Selecciona banco o efectivo",
    }),
    descripcion: z.string().trim().max(200).optional().default(""),
    monto: z.coerce.number().finite("Monto no válido").int("Ingresa pesos sin decimales").positive("El monto debe ser mayor a 0"),
  })
  .strict();

export type CajaColombiaCategorizedTransactionInput = z.infer<
  typeof cajaColombiaCategorizedTransactionSchema
>;

export const cajaColombiaCategorySchema = z.object({
  slug: z.string().trim().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Usa minúsculas, números y guiones").max(60),
  name: z.string().trim().min(1, "Nombre requerido").max(80),
  entryKind: z.enum(["income", "expense"]),
  groupName: z.string().trim().min(1, "Grupo requerido").max(60),
  moneyScope: z.enum(["personal", "work", "shared"]),
  isActive: z.boolean(),
  sortOrder: z.number().int().min(0).optional(),
}).strict();

export type CajaColombiaCategoryInput = z.infer<typeof cajaColombiaCategorySchema>;
export const cajaColombiaCategoryMutationSchema = cajaColombiaCategorySchema.extend({ id: z.number().int().positive() }).strict();

/** Payments for the independent long-term real-estate investment in Colombia. */
export const realEstatePaymentMethodSchema = z.enum(["pse", "transfer", "cash", "other"]);
export const realEstatePaymentSchema = z.object({
  installmentId: z.coerce.number().int().positive("Selecciona una cuota"),
  paidOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha no válida"),
  amount: z.coerce.number().finite("Monto no válido").int("Ingresa pesos sin decimales").positive("El monto debe ser mayor a 0"),
  paymentMethod: realEstatePaymentMethodSchema,
  walletId: z.preprocess(
    (value) => value === "" || value === null || value === undefined ? undefined : Number(value),
    z.number().int().positive().optional(),
  ),
  affectsCash: z.boolean().default(true),
  reference: z.string().trim().max(120).default(""),
  notes: z.string().trim().max(500).default(""),
}).strict().superRefine((value, context) => {
  if (value.affectsCash && !value.walletId) {
    context.addIssue({ code: "custom", path: ["walletId"], message: "Selecciona la cuenta o efectivo que pagó la cuota" });
  }
});
export type RealEstatePaymentInput = z.infer<typeof realEstatePaymentSchema>;
export const realEstatePaymentMutationSchema = realEstatePaymentSchema.extend({
  id: z.coerce.number().int().positive(),
  fingerprint: z.string().min(1, "fingerprint requerido"),
}).strict();
export type RealEstatePaymentMutationInput = z.infer<typeof realEstatePaymentMutationSchema>;
export const realEstatePaymentDeleteSchema = z.object({
  id: z.coerce.number().int().positive(),
  fingerprint: z.string().min(1, "fingerprint requerido"),
}).strict();

/** Formato nuevo de Caja Chile: separa tipo, categoría y ámbito del dinero. */
export const cajaChileCategorizedTransactionSchema = z
  .object({
    fecha: z.string().regex(dateRegex, "Formato: DD/MM/YYYY"),
    movementKind: z.enum(["income", "expense"], {
      message: "Selecciona si es ingreso o gasto",
    }),
    categorySlug: z
      .string()
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Categoría no válida"),
    moneyScope: z.enum(["personal", "work", "shared"], {
      message: "Selecciona el ámbito del movimiento",
    }),
    descripcion: z.string().trim().max(200).optional().default(""),
    monto: z.coerce.number().finite("Monto no válido").positive("El monto debe ser mayor a 0"),
    merchant: z.string().trim().max(120).optional().default(""),
    notes: z.string().trim().max(500).optional().default(""),
  })
  .strict();

export type CajaChileCategorizedTransactionInput = z.infer<
  typeof cajaChileCategorizedTransactionSchema
>;

/** Asignación explícita de una categoría a un grupo histórico de movimientos. */
export const cajaChileCategoryReviewSchema = z
  .object({
    descriptionKey: z.string().max(200, "Descripción no válida"),
    movementKind: z.enum(["income", "expense"]),
    categorySlug: z
      .string()
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Categoría no válida"),
    moneyScope: z.enum(["personal", "work", "shared"]),
  })
  .strict();

export type CajaChileCategoryReviewInput = z.infer<typeof cajaChileCategoryReviewSchema>;

/** Preferencias de alertas dentro de la app para Caja Chile. */
export const cajaChileAlertSettingsSchema = z
  .object({
    budgetAlertEnabled: z.boolean(),
    budgetThresholdPct: z.number().int("Usa un número entero").min(50, "Mínimo 50%").max(99, "Máximo 99%"),
    deficitAlertEnabled: z.boolean(),
    unusualSpendEnabled: z.boolean(),
    unusualSpendThresholdPct: z.number().int("Usa un número entero").min(10, "Mínimo 10%").max(200, "Máximo 200%"),
    recurringAlertEnabled: z.boolean(),
  })
  .strict();

export type CajaChileAlertSettingsInput = z.infer<typeof cajaChileAlertSettingsSchema>;

/** Límites mensuales base por categoría de gasto para Caja Chile. */
export const cajaChileBudgetsSchema = z
  .object({
    budgets: z
      .array(
        z
          .object({
            categoryId: z.number().int().positive("Categoría no válida"),
            monthlyLimit: z.coerce.number().finite("Monto no válido").min(0, "El monto no puede ser negativo"),
          })
          .strict()
      )
      .min(1, "Incluye al menos una categoría")
      .max(30, "Demasiadas categorías"),
  })
  .strict();

export type CajaChileBudgetsInput = z.infer<typeof cajaChileBudgetsSchema>;

export const cajaChileRecurringRuleSchema = z.object({
  categoryId: z.number().int().positive(),
  movementKind: z.enum(["income", "expense"]),
  moneyScope: z.enum(["personal", "work", "shared"]),
  description: z.string().trim().min(1).max(200),
  amount: z.coerce.number().finite().positive(),
  dayOfMonth: z.coerce.number().int().min(1).max(28),
  isActive: z.boolean(),
}).strict();
export type CajaChileRecurringRuleInput = z.infer<typeof cajaChileRecurringRuleSchema>;

export const cajaChileRecurringRuleMutationSchema = cajaChileRecurringRuleSchema.extend({
  id: z.number().int().positive(),
}).strict();

export const cajaChileIdSchema = z.object({
  id: z.number().int().positive(),
}).strict();

export const cajaChileRecurringOccurrenceSchema = z.object({
  ruleId: z.number().int().positive(),
  occurrenceOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha no válida"),
}).strict();
export type CajaChileRecurringOccurrenceInput = z.infer<typeof cajaChileRecurringOccurrenceSchema>;

const categorySlugRegex = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const cajaChileCategorySchema = z.object({
  slug: z.string().trim().regex(categorySlugRegex, "Usa minúsculas, números y guiones").max(60),
  name: z.string().trim().min(1, "Nombre requerido").max(80),
  entryKind: z.enum(["income", "expense"]),
  groupName: z.string().trim().min(1, "Grupo requerido").max(60),
  moneyScope: z.enum(["personal", "work", "shared"]),
  isActive: z.boolean(),
  sortOrder: z.number().int().min(0).optional(),
}).strict();
export type CajaChileCategoryInput = z.infer<typeof cajaChileCategorySchema>;
export const cajaChileCategoryMutationSchema = cajaChileCategorySchema.extend({
  id: z.number().int().positive(),
}).strict();

const treasuryAmount = z.coerce
  .number()
  .finite("Monto no válido")
  .int("Ingresa pesos sin decimales")
  .min(0, "El monto no puede ser negativo")
  .max(999_999_999_999, "Monto demasiado alto");

const treasurySignedAmount = z.coerce
  .number()
  .finite("Monto no válido")
  .int("Ingresa pesos sin decimales")
  .min(-999_999_999_999, "Monto demasiado bajo")
  .max(999_999_999_999, "Monto demasiado alto");

const treasuryName = z.string().trim().min(1, "Nombre requerido").max(80, "Máximo 80 caracteres");
const treasuryVersion = z.number().int().positive();

export const treasuryBankAccountSchema = z.object({
  name: treasuryName,
  balance: treasuryAmount,
}).strict();
export type TreasuryBankAccountInput = z.infer<typeof treasuryBankAccountSchema>;

export const treasuryBankAccountMutationSchema = treasuryBankAccountSchema.extend({
  id: z.number().int().positive(),
  version: treasuryVersion,
}).strict();
export type TreasuryBankAccountMutationInput = z.infer<typeof treasuryBankAccountMutationSchema>;

export const treasuryRouteSchema = z.object({
  name: treasuryName,
  systemCash: treasurySignedAmount,
  physicalCash: treasuryAmount,
  myMoneyStoreId: z.coerce.number().int("Ingresa un ID entero").positive("El ID debe ser mayor a cero").nullable(),
  myMoneyScale: z.coerce.number().int().refine((value) => value === 1 || value === 1000, "Selecciona un formato válido").default(1),
}).strict();
export type TreasuryRouteInput = z.infer<typeof treasuryRouteSchema>;

export const treasuryRouteMutationSchema = treasuryRouteSchema.extend({
  id: z.number().int().positive(),
  version: treasuryVersion,
}).strict();
export type TreasuryRouteMutationInput = z.infer<typeof treasuryRouteMutationSchema>;

export const treasuryArchiveSchema = z.object({
  id: z.number().int().positive(),
  version: treasuryVersion,
}).strict();
export type TreasuryArchiveInput = z.infer<typeof treasuryArchiveSchema>;

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha no válida");
function isMondayToSaturday(value: string): boolean {
  const [year, month, day] = value.split("-").map(Number);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return weekday >= 1 && weekday <= 6;
}
const treasuryRate = z.coerce.number().finite("Porcentaje no válido").min(0, "No puede ser negativo").max(100, "Máximo 100%");

export const treasuryWorkerSchema = z.object({
  name: treasuryName,
  commissionRate: treasuryRate,
  routeIds: z.array(z.number().int().positive()).max(30).default([]),
}).strict();
export type TreasuryWorkerInput = z.infer<typeof treasuryWorkerSchema>;
export const treasuryWorkerMutationSchema = treasuryWorkerSchema.extend({ id: z.number().int().positive(), version: treasuryVersion }).strict();
export type TreasuryWorkerMutationInput = z.infer<typeof treasuryWorkerMutationSchema>;

export const treasuryPayrollDaySchema = z.object({
  collectedOn: isoDate,
  amount: treasuryAmount,
}).strict();

/** Parte reutilizable por el formulario y la API de recaudos semanales. */
export const treasuryPayrollDaysSchema = z.object({
  days: z.array(treasuryPayrollDaySchema).length(6, "Ingresa los seis días de lunes a sábado"),
}).strict();
export type TreasuryPayrollDaysInput = z.infer<typeof treasuryPayrollDaysSchema>;

export const treasuryPayrollCollectionSchema = treasuryPayrollDaysSchema.extend({
  workerId: z.number().int().positive(),
  weekStart: isoDate,
}).strict();
export type TreasuryPayrollCollectionInput = z.infer<typeof treasuryPayrollCollectionSchema>;

export const treasuryPayrollPaymentSchema = z.object({
  workerId: z.number().int().positive(),
  weekStart: isoDate,
  sourceType: z.enum(["bank_account", "route_cash"]),
  sourceId: z.number().int().positive(),
}).strict();
export type TreasuryPayrollPaymentInput = z.infer<typeof treasuryPayrollPaymentSchema>;

export const treasuryCollectionReportSchema = z.object({
  occurredOn: isoDate,
  workerId: z.number().int().positive(),
  routeId: z.number().int().positive(),
  cashAmount: treasuryAmount,
  transferAmount: treasuryAmount,
  bankAccountId: z.number().int().positive().nullable(),
  notes: z.string().trim().max(300, "Máximo 300 caracteres").default(""),
}).strict().superRefine((value, context) => {
  if (!isMondayToSaturday(value.occurredOn)) {
    context.addIssue({ code: "custom", path: ["occurredOn"], message: "Los recaudos solo se registran de lunes a sábado" });
  }
  if (value.cashAmount + value.transferAmount <= 0) {
    context.addIssue({ code: "custom", path: ["cashAmount"], message: "Registra efectivo, transferencia o ambos" });
  }
  if (value.transferAmount > 0 && !value.bankAccountId) {
    context.addIssue({ code: "custom", path: ["bankAccountId"], message: "Selecciona la cuenta que recibió la transferencia" });
  }
  if (value.transferAmount === 0 && value.bankAccountId) {
    context.addIssue({ code: "custom", path: ["bankAccountId"], message: "Solo selecciona una cuenta si hubo transferencias" });
  }
});
export type TreasuryCollectionReportInput = z.infer<typeof treasuryCollectionReportSchema>;

export const treasuryCollectionReportMutationSchema = treasuryCollectionReportSchema.extend({
  id: z.number().int().positive(),
  version: treasuryVersion,
}).strict();
export type TreasuryCollectionReportMutationInput = z.infer<typeof treasuryCollectionReportMutationSchema>;

export const treasuryCashMovementSchema = z.object({
  occurredOn: isoDate,
  movementType: z.enum(["loan", "expense", "transfer"]),
  sourceType: z.enum(["bank_account", "route_cash"]),
  sourceId: z.number().int().positive(),
  destinationType: z.enum(["bank_account", "route_cash"]).nullable(),
  destinationId: z.number().int().positive().nullable(),
  amount: treasuryAmount.refine((amount) => amount > 0, "El monto debe ser mayor a 0"),
  description: z.string().trim().min(1, "Describe el movimiento").max(200, "Máximo 200 caracteres"),
}).strict().superRefine((value, context) => {
  const isTransfer = value.movementType === "transfer";
  if (isTransfer && (!value.destinationType || !value.destinationId)) {
    context.addIssue({ code: "custom", path: ["destinationId"], message: "Selecciona el destino del traslado" });
  }
  if (!isTransfer && (value.destinationType || value.destinationId)) {
    context.addIssue({ code: "custom", path: ["destinationId"], message: "Los préstamos y gastos no llevan destino interno" });
  }
  if (isTransfer && value.sourceType === value.destinationType && value.sourceId === value.destinationId) {
    context.addIssue({ code: "custom", path: ["destinationId"], message: "El origen y destino deben ser distintos" });
  }
});
export type TreasuryCashMovementInput = z.infer<typeof treasuryCashMovementSchema>;

export const treasuryCashMovementMutationSchema = treasuryCashMovementSchema.extend({
  id: z.number().int().positive(),
  version: treasuryVersion,
}).strict();
export type TreasuryCashMovementMutationInput = z.infer<typeof treasuryCashMovementMutationSchema>;

const treasuryDailyReconciliationEntrySchema = z.object({
  locationType: z.enum(["bank_account", "route_cash"]),
  locationId: z.number().int().positive(),
  actualAmount: treasuryAmount,
}).strict();

export const treasuryDailyReconciliationSchema = z.object({
  reconciledOn: isoDate,
  notes: z.string().trim().max(500, "Máximo 500 caracteres").default(""),
  entries: z.array(treasuryDailyReconciliationEntrySchema).min(1, "No hay saldos para cuadrar").max(100),
}).strict().superRefine((value, context) => {
  const seen = new Set<string>();
  value.entries.forEach((entry, index) => {
    const key = `${entry.locationType}:${entry.locationId}`;
    if (seen.has(key)) {
      context.addIssue({ code: "custom", path: ["entries", index], message: "Cada cuenta o ruta solo puede aparecer una vez" });
    }
    seen.add(key);
  });
});
export type TreasuryDailyReconciliationInput = z.infer<typeof treasuryDailyReconciliationSchema>;

export const treasuryDailyReconciliationMutationSchema = treasuryDailyReconciliationSchema.extend({
  version: treasuryVersion,
}).strict();
export type TreasuryDailyReconciliationMutationInput = z.infer<typeof treasuryDailyReconciliationMutationSchema>;

/** Schemas for the independent family-loan ledger in Colombia. */
export const loanDirectionSchema = z.enum(["receivable", "payable"]);
export const loanEntryTypeSchema = z.enum(["loan", "payment"]);
export const loanEntrySchema = z.object({
  fecha: z.string().regex(dateRegex, "Formato: DD/MM/YYYY"),
  personId: z.preprocess(
    (value) => value === "" || value === null || value === undefined ? undefined : Number(value),
    z.number().int().positive().optional(),
  ),
  persona: z.string().trim().max(100),
  direction: loanDirectionSchema,
  entryType: loanEntryTypeSchema,
  monto: z.coerce.number().int("Ingresa pesos sin decimales").positive("Monto debe ser mayor a 0"),
  observaciones: z.string().trim().max(300).default(""),
}).strict().superRefine((value, context) => {
  if (!value.personId && !value.persona) {
    context.addIssue({ code: "custom", path: ["persona"], message: "Selecciona una persona o crea una nueva" });
  }
  if (value.entryType === "payment" && !value.personId) {
    context.addIssue({ code: "custom", path: ["personId"], message: "Para registrar un abono debes seleccionar una persona existente" });
  }
});

export type LoanEntryInput = z.infer<typeof loanEntrySchema>;
export const loanEntryMutationSchema = loanEntrySchema.extend({
  id: z.coerce.number().int().positive(),
  fingerprint: z.string().min(1, "fingerprint requerido"),
}).strict();
export type LoanEntryMutationInput = z.infer<typeof loanEntryMutationSchema>;

/** Payload independiente para eliminar; no hereda los refinamientos del formulario. */
export const loanEntryDeleteSchema = z.object({
  id: z.coerce.number().int().positive(),
  fingerprint: z.string().min(1, "fingerprint requerido"),
}).strict();

/** Schema for Control Busetas */
export const busetaSchema = z.object({
  fecha: z.string().regex(dateRegex, "Formato: DD/MM/YYYY"),
  buseta: z.string().trim().default(""),
  ruta: z.string().default(""),
  pasajeros: z.coerce.number().int().min(0).default(0),
  precioPasaje: z.coerce.number().min(0).default(0),
  brutoTotal: z.coerce.number().min(0).default(0),
  acpm: z.coerce.number().min(0).default(0),
  basico: z.coerce.number().min(0).default(0),
  varios: z.coerce.number().min(0).default(0),
  montajeLlanta: z.coerce.number().min(0).default(0),
  otros: z.coerce.number().min(0).default(0),
  totalGastos: z.coerce.number().min(0).default(0),
  netoTotal: z.coerce.number().default(0),
  nota: z.string().max(300).default(""),
});

export type BusetaInput = z.infer<typeof busetaSchema>;

const busetaDateSchema = z.string().refine(
  (value) => /^\d{4}-\d{2}-\d{2}$/.test(value) || /^\d{1,2}[/-]\d{1,2}[/-]\d{4}$/.test(value),
  "Formato de fecha inválido"
);
const busetaEntryTypeSchema = z.enum(["trip", "expense", "adjustment"]);
const busetaStatusSchema = z.enum(["confirmed", "pending_review", "rejected"]);
const busetaConfidenceSchema = z.enum(["high", "medium", "low"]);
const busetaExpenseCategorySchema = z.enum(["acpm", "basico", "varios", "montaje_llanta", "otros", "sueldo", "parqueadero", "rodamiento"]);

/** Payload from n8n/Evolution API. The server computes totals and status. */
export const busetaIngestionSchema = z.object({
  sourceEventId: z.string().trim().min(1).max(200),
  occurredOn: busetaDateSchema,
  entryType: busetaEntryTypeSchema.default("trip"),
  vehicleCode: z.string().trim().max(30).nullable().optional(),
  routeCode: z.string().trim().max(40).nullable().optional(),
  expenseCategory: busetaExpenseCategorySchema.nullable().optional(),
  reportedPassengers: z.coerce.number().int().min(0).nullable().optional(),
  registerDeparture: z.coerce.number().int().min(0).nullable().optional(),
  registerArrival: z.coerce.number().int().min(0).nullable().optional(),
  fareAmount: z.coerce.number().min(0).optional(),
  grossAmount: z.coerce.number().min(0).optional(),
  acpmAmount: z.coerce.number().min(0).default(0),
  basicoAmount: z.coerce.number().min(0).default(0),
  variosAmount: z.coerce.number().min(0).default(0),
  montajeLlantaAmount: z.coerce.number().min(0).default(0),
  otrosAmount: z.coerce.number().min(0).default(0),
  confidence: busetaConfidenceSchema.nullable().optional(),
  notes: z.string().trim().max(500).default(""),
  rawPayload: z.unknown().optional(),
}).strict().superRefine((value, context) => {
  // En las boletas de WhatsApp los campos operativos pueden ser ilegibles.
  // La fecha y los importes financieros son suficientes para guardar el reporte;
  // Ruta, buseta, tarifa y registros se pueden corregir después desde MiCaja.
  if (value.entryType !== "trip" && !value.expenseCategory) {
    context.addIssue({ code: "custom", path: ["expenseCategory"], message: "Categoría de gasto requerida" });
  }
});

export type BusetaIngestionInput = z.infer<typeof busetaIngestionSchema>;

/** Form/API schema for a manually corrected or reviewed PostgreSQL entry. */
export const busetaEntryMutationSchema = z.object({
  occurredOn: busetaDateSchema,
  entryType: busetaEntryTypeSchema,
  vehicleCode: z.string().trim().max(30).nullable().optional(),
  routeCode: z.string().trim().max(40).nullable().optional(),
  expenseCategory: busetaExpenseCategorySchema.nullable().optional(),
  reportedPassengers: z.coerce.number().int().min(0).nullable().optional(),
  registerDeparture: z.coerce.number().int().min(0).nullable().optional(),
  registerArrival: z.coerce.number().int().min(0).nullable().optional(),
  fareAmount: z.coerce.number().min(0).default(0),
  grossAmount: z.coerce.number().min(0).default(0),
  acpmAmount: z.coerce.number().min(0).default(0),
  basicoAmount: z.coerce.number().min(0).default(0),
  variosAmount: z.coerce.number().min(0).default(0),
  montajeLlantaAmount: z.coerce.number().min(0).default(0),
  otrosAmount: z.coerce.number().min(0).default(0),
  status: busetaStatusSchema.default("confirmed"),
  confidence: busetaConfidenceSchema.nullable().optional(),
  notes: z.string().trim().max(500).default(""),
}).strict().superRefine((value, context) => {
  // Los datos operativos pueden completarse más tarde; no bloquean la corrección
  // de los importes financieros de una boleta ya guardada.
  if (value.entryType !== "trip" && !value.expenseCategory) {
    context.addIssue({ code: "custom", path: ["expenseCategory"], message: "Categoría requerida para un gasto" });
  }
});

export type BusetaEntryMutation = z.infer<typeof busetaEntryMutationSchema>;

/** Schema for Portafolio entries */
export const portafolioSchema = z.object({
  etf: z.enum(["GOOG", "BTC"], {
    message: "Activo debe ser GOOG o BTC",
  }),
  nombre: z.string().min(1, "Nombre requerido"),
  fechaCompra: z.string().regex(dateRegex, "Formato: DD/MM/YYYY"),
  cantidad: z.coerce.number().positive("Cantidad debe ser mayor a 0"),
  precioCompra: z.coerce.number().positive("Precio debe ser mayor a 0"),
  inversionInicial: z.coerce.number().positive("Inversión debe ser mayor a 0"),
});

export type PortafolioInput = z.infer<typeof portafolioSchema>;

const portfolioOperationTypeSchema = z.enum(["buy", "sell", "dividend", "fee"]);
const portfolioAssetTypeSchema = z.enum(["stock", "etf", "crypto", "fund", "other"]);

export const portfolioOperationMutationSchema = z.object({
  brokerId: z.coerce.number().int().positive().optional(),
  newBrokerName: z.string().trim().min(1).max(80).optional(),
  assetId: z.coerce.number().int().positive().optional(),
  newAsset: z.object({
    symbol: z.string().trim().toUpperCase().regex(/^[A-Z0-9.\-]{1,20}$/, "Símbolo inválido"),
    marketSymbol: z.string().trim().toUpperCase().min(1).max(30),
    name: z.string().trim().min(1).max(120),
    assetType: portfolioAssetTypeSchema,
  }).optional(),
  occurredOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida"),
  operationType: portfolioOperationTypeSchema,
  quantity: z.coerce.number().min(0),
  unitPrice: z.coerce.number().positive().nullable(),
  grossAmount: z.coerce.number().positive("Monto requerido"),
  feeAmount: z.coerce.number().min(0).default(0),
  notes: z.string().trim().max(300).default(""),
}).superRefine((value, context) => {
  if (!value.brokerId && !value.newBrokerName) context.addIssue({ code: "custom", path: ["brokerId"], message: "Elige o crea un broker" });
  if (!value.assetId && !value.newAsset) context.addIssue({ code: "custom", path: ["assetId"], message: "Elige o crea un activo" });
  if (value.operationType === "buy" || value.operationType === "sell") {
    if (value.quantity <= 0) context.addIssue({ code: "custom", path: ["quantity"], message: "Las unidades deben ser mayores a cero" });
    if (!value.unitPrice) context.addIssue({ code: "custom", path: ["unitPrice"], message: "El precio es obligatorio" });
  } else if (value.quantity !== 0 || value.unitPrice !== null) {
    context.addIssue({ code: "custom", path: ["quantity"], message: "Dividendos y comisiones no usan unidades ni precio" });
  }
});

export type PortfolioOperationMutation = z.infer<typeof portfolioOperationMutationSchema>;

/** Request used to modify a previously recorded portfolio operation. */
export const portfolioOperationUpdateSchema = z.intersection(
  z.object({
    id: z.coerce.number().int().positive(),
    version: z.coerce.number().int().positive(),
  }),
  portfolioOperationMutationSchema,
);

export type PortfolioOperationUpdate = z.infer<typeof portfolioOperationUpdateSchema>;

/** A version is required so an old screen cannot delete a newer correction. */
export const portfolioOperationDeleteSchema = z.object({
  id: z.coerce.number().int().positive(),
  version: z.coerce.number().int().positive(),
});

export type PortfolioOperationDelete = z.infer<typeof portfolioOperationDeleteSchema>;

/** Mutation request wrapper — used for PUT and DELETE */
export const mutationRequestSchema = z.object({
  rowIndex: z.number().int().min(1, "rowIndex debe ser >= 1"),
  fingerprint: z.string().min(1, "fingerprint requerido"),
});

export type MutationRequest = z.infer<typeof mutationRequestSchema>;
