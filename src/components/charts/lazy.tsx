"use client";

import dynamic from "next/dynamic";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/**
 * Versiones diferidas de los gráficos. Chart.js (~70 KB comprimido) solo se
 * descarga cuando un gráfico se muestra, no en la carga inicial de la página.
 * Cada marcador reserva la misma altura que el gráfico para evitar saltos.
 */
function ChartPlaceholder({ className }: { className: string }) {
  return (
    <div className={cn("rounded-xl border p-4", className)} role="status" aria-label="Cargando gráfico">
      <Skeleton className="h-full w-full" />
    </div>
  );
}

export const MonthlyChart = dynamic(() => import("@/components/MonthlyChart"), {
  ssr: false,
  loading: () => <ChartPlaceholder className="h-80" />,
});

export const TasaAhorroChart = dynamic(() => import("@/app/TasaAhorroChart"), {
  ssr: false,
  loading: () => <ChartPlaceholder className="h-64" />,
});

export const CategoryPieChart = dynamic(() => import("@/app/caja-chile/CategoryPieChart"), {
  ssr: false,
  loading: () => <ChartPlaceholder className="h-64" />,
});

export const SaldoAcumuladoChart = dynamic(() => import("@/app/caja-chile/SaldoAcumuladoChart"), {
  ssr: false,
  loading: () => <ChartPlaceholder className="h-64" />,
});

export const BusetasCharts = dynamic(() => import("@/app/busetas/BusetasCharts"), {
  ssr: false,
  loading: () => <ChartPlaceholder className="mt-14 h-72" />,
});
