import Link from "next/link";
import { FiArrowLeft } from "react-icons/fi";
import { getCajaChileAlertSettings } from "@/lib/finance/caja-chile-alert-settings";
import AlertSettingsForm from "./AlertSettingsForm";

export const dynamic = "force-dynamic";

export default async function CajaChileAlertsPage() {
  const settings = await getCajaChileAlertSettings();
  const provider = process.env.CASH_CHILE_DATA_SOURCE ?? process.env.FINANCE_DATA_SOURCE ?? "sheets";

  if (provider !== "postgres") {
    return (
      <div className="mx-auto max-w-3xl rounded-3xl border bg-card p-8 text-center">
        <h1 className="text-xl font-bold">Alertas no disponibles</h1>
        <p className="mt-2 text-sm text-muted-foreground">Caja Chile debe estar conectada a PostgreSQL para guardar tus preferencias.</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-7">
      <div>
        <Link href="/caja-chile" className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground">
          <FiArrowLeft aria-hidden="true" size={16} />
          Volver a Caja Chile
        </Link>
        <h1 className="mt-3 text-3xl font-bold tracking-tight">Alertas de Caja Chile</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">Elige qué avisos ves dentro de la app y desde qué punto te interesan. No se envía nada fuera de la app.</p>
      </div>
      <AlertSettingsForm initial={settings} />
    </div>
  );
}
