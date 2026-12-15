// Tipos y valores iniciales sin dependencias de servidor: se pueden importar desde componentes de cliente.

export type CajaChileAlertSettings = {
  budgetAlertEnabled: boolean;
  /** Porcentaje del límite mensual desde el cual se avisa (50–99). */
  budgetThresholdPct: number;
  deficitAlertEnabled: boolean;
  unusualSpendEnabled: boolean;
  /** Porcentaje sobre el promedio histórico desde el cual el gasto se considera inusual (10–200). */
  unusualSpendThresholdPct: number;
  recurringAlertEnabled: boolean;
};

/** Valores que la app usaba antes de que fueran configurables. */
export const DEFAULT_ALERT_SETTINGS: CajaChileAlertSettings = {
  budgetAlertEnabled: true,
  budgetThresholdPct: 80,
  deficitAlertEnabled: true,
  unusualSpendEnabled: true,
  unusualSpendThresholdPct: 30,
  recurringAlertEnabled: true,
};
