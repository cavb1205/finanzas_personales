import Link from "next/link";
import { FiArrowLeft } from "react-icons/fi";
import { getCajaChileAlertSettings } from "@/lib/finance/caja-chile-alert-settings";
import { getCajaChileBudgetHistory, getCajaChileBudgetOverview } from "@/lib/finance/caja-chile-budgets";
import BudgetManager from "./BudgetManager";

export const dynamic = "force-dynamic";

export default async function CajaChileBudgetsPage() {
  const alertSettings = await getCajaChileAlertSettings();
  const [overview, history] = await Promise.all([
    getCajaChileBudgetOverview({ threshold: alertSettings.budgetThresholdPct / 100, enabled: alertSettings.budgetAlertEnabled }),
    getCajaChileBudgetHistory(),
  ]);

  if (!overview || !history) {
    return (
      <div className="mx-auto max-w-3xl rounded-3xl border bg-card p-8 text-center">
        <h1 className="text-xl font-bold">Presupuestos no disponibles</h1>
        <p className="mt-2 text-sm text-muted-foreground">Caja Chile debe estar conectada a PostgreSQL para guardar presupuestos.</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-7">
      <div>
        <Link href="/caja-chile" className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground">
          <FiArrowLeft aria-hidden="true" size={16} />
          Volver a Caja Chile
        </Link>
        <h1 className="mt-3 text-3xl font-bold tracking-tight">Presupuestos mensuales</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">Configura límites que se repiten cada mes. Caja Chile compara el gasto real y te alerta al acercarte al máximo.</p>
      </div>
      <BudgetManager overview={overview} history={history} />
    </div>
  );
}
