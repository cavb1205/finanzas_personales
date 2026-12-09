import { FiClock, FiTruck } from "react-icons/fi";
import { getBusetaSnapshot } from "@/lib/finance/busetas";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { BusetasCharts } from "@/components/charts/lazy";
import BusetasMes from "./BusetasMes";
import BusetasOverview from "./BusetasOverview";
import EmptyState from "@/components/EmptyState";
import BusetasCrud from "./BusetasCrud";

export const dynamic = "force-dynamic";

export default async function BusetasPage() {
  const snapshot = await getBusetaSnapshot();
  const entries = snapshot.entries;
  const pendingEntries = entries.filter((entry) => entry.status === "pending_review");
  const dashboard = {
    monthly: snapshot.monthly,
    gastos: snapshot.gastos,
  };

  if (entries.length === 0) {
    return (
      <div className="space-y-8">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Control Busetas</h1>
          <p className="text-muted-foreground text-sm mt-1">Operación diaria del negocio de transporte</p>
        </div>
        <Separator />
        <EmptyState
          title="Sin datos de busetas"
          description="No hay registros de viajes disponibles en este momento."
        />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex items-center gap-3">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-500/10">
          <FiTruck size={18} className="text-blue-400" />
        </div>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Control Busetas</h1>
          <p className="text-muted-foreground text-sm">Resultado, gastos y rendimiento de la operación · COP</p>
        </div>
      </div>

      <Separator />

      {snapshot.pendingCount > 0 && (
        <div role="status" className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-700 dark:text-amber-300">
          Tienes {snapshot.pendingCount} reporte{snapshot.pendingCount === 1 ? "" : "s"} pendiente{snapshot.pendingCount === 1 ? "" : "s"} de revisión. No se incluye{snapshot.pendingCount === 1 ? "" : "n"} en los totales hasta confirmarlo{snapshot.pendingCount === 1 ? "" : "s"}.
        </div>
      )}

      <Separator />

      <Tabs defaultValue={snapshot.pendingCount > 0 ? "pendientes" : "resumen"}>
        <TabsList className="w-full justify-start overflow-x-auto sm:w-fit">
          <TabsTrigger value="resumen">Resumen ejecutivo</TabsTrigger>
          {snapshot.pendingCount > 0 && <TabsTrigger value="pendientes" className="gap-1.5"><FiClock size={14} aria-hidden="true" />Pendientes ({snapshot.pendingCount})</TabsTrigger>}
          <TabsTrigger value="mes">Detalle mensual</TabsTrigger>
          <TabsTrigger value="historico">Tendencias</TabsTrigger>
        </TabsList>

        <TabsContent value="resumen" className="mt-6">
          <BusetasOverview entries={entries} monthly={dashboard.monthly} pendingCount={snapshot.pendingCount} />
        </TabsContent>

        {snapshot.pendingCount > 0 && (
          <TabsContent value="pendientes" className="mt-6">
            <section className="space-y-4">
              <div className="rounded-2xl border border-amber-500/25 bg-amber-500/10 p-4 sm:p-5">
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-300"><FiClock size={17} aria-hidden="true" /></span>
                  <div>
                    <h2 className="font-semibold text-amber-900 dark:text-amber-100">Reportes por confirmar</h2>
                    <p className="mt-1 text-sm leading-6 text-amber-800/80 dark:text-amber-200/75">Revisa los datos leídos de WhatsApp. Al confirmar, el registro se incluirá en los totales financieros; mientras tanto no modifica el resultado.</p>
                  </div>
                </div>
              </div>
              <BusetasCrud entries={pendingEntries} showNew={false} />
            </section>
          </TabsContent>
        )}

        <TabsContent value="mes" className="mt-6">
          <BusetasMes entries={entries} />
        </TabsContent>

        <TabsContent value="historico" className="mt-6">
          <BusetasCharts monthly={dashboard.monthly} gastos={dashboard.gastos} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
