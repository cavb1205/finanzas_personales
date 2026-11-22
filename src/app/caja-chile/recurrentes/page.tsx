import Link from "next/link";
import { FiArrowLeft } from "react-icons/fi";
import { getCajaChileRecurringOverview } from "@/lib/finance/caja-chile-recurring";
import RecurringRulesManager from "./RecurringRulesManager";

export const dynamic = "force-dynamic";

export default async function CajaChileRecurringPage() {
  const overview = await getCajaChileRecurringOverview();
  if (!overview) {
    return <div className="mx-auto max-w-3xl rounded-3xl border bg-card p-8 text-center"><h1 className="text-xl font-bold">Planificación no disponible</h1><p className="mt-2 text-sm text-muted-foreground">Caja Chile debe estar conectada a PostgreSQL.</p></div>;
  }
  return (
    <div className="mx-auto max-w-6xl space-y-7">
      <div>
        <Link href="/caja-chile" className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"><FiArrowLeft aria-hidden="true" size={16} />Volver a Caja Chile</Link>
        <h1 className="mt-3 text-3xl font-bold tracking-tight">Movimientos recurrentes</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">Planifica pagos e ingresos que se repiten. Las plantillas te ayudan a anticiparlos: nunca crean un movimiento real sin que lo registres.</p>
      </div>
      <RecurringRulesManager overview={overview} />
    </div>
  );
}
