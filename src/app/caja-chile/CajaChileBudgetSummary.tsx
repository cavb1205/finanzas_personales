import Link from "next/link";
import { FiAlertTriangle, FiArrowRight, FiCheckCircle, FiTarget } from "react-icons/fi";
import { buttonVariants } from "@/components/ui/button";
import { formatCLP } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { CajaChileBudgetOverview } from "@/lib/finance/caja-chile-budgets";

export default function CajaChileBudgetSummary({ overview }: { overview: CajaChileBudgetOverview | null }) {
  if (!overview) return null;

  if (overview.configuredCount === 0) {
    return (
      <section aria-labelledby="presupuestos-title" className="rounded-3xl border border-dashed bg-muted/20 p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex gap-3">
            <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
              <FiTarget size={19} />
            </span>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">Siguiente control</p>
              <h2 id="presupuestos-title" className="mt-1 text-lg font-bold">Define tus presupuestos mensuales</h2>
              <p className="mt-1 max-w-xl text-sm leading-6 text-muted-foreground">Pon un límite por categoría y te avisaré antes de excederlo.</p>
            </div>
          </div>
          <Link href="/caja-chile/presupuestos" className={buttonVariants({ className: "min-h-11 shrink-0" })}>
            Configurar
            <FiArrowRight aria-hidden="true" className="ml-2" size={16} />
          </Link>
        </div>
      </section>
    );
  }

  const isOverBudget = overview.remaining < 0;
  const usage = overview.totalLimit > 0 ? overview.totalSpent / overview.totalLimit : 0;
  const alertSummary = overview.alerts[0];

  return (
    <section aria-labelledby="presupuestos-title" className="rounded-3xl border bg-card p-5 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            <FiTarget aria-hidden="true" size={14} />
            Control de presupuestos
          </div>
          <h2 id="presupuestos-title" className="mt-1 text-lg font-bold">{overview.monthLabel}</h2>
        </div>
        <Link href="/caja-chile/presupuestos" className={buttonVariants({ variant: "outline", size: "sm", className: "min-h-10" })}>
          Ajustar límites
        </Link>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[1.1fr_1.9fr] lg:items-center">
        <div>
          <p className={cn("font-mono text-2xl font-bold tracking-tight", isOverBudget ? "text-rose-600 dark:text-rose-400" : "text-emerald-700 dark:text-emerald-400")}>
            {formatCLP(Math.abs(overview.remaining))}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">{isOverBudget ? "por encima del límite total" : "disponibles en los límites configurados"}</p>
        </div>
        <div>
          <div className="flex justify-between gap-3 text-sm">
            <span className="font-medium">{formatCLP(overview.totalSpent)} gastados</span>
            <span className="font-mono text-muted-foreground">de {formatCLP(overview.totalLimit)}</span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
            <div
              className={cn("h-full rounded-full", isOverBudget ? "bg-rose-500" : overview.alertsEnabled && usage >= overview.alertThreshold ? "bg-amber-500" : "bg-emerald-500")}
              style={{ width: `${Math.min(usage * 100, 100)}%` }}
            />
          </div>
          <div className="mt-3 flex items-start gap-2 text-sm">
            {alertSummary ? (
              <>
                <FiAlertTriangle aria-hidden="true" className="mt-0.5 shrink-0 text-amber-500" size={16} />
                <p><span className="font-semibold">Atención:</span> {alertSummary.name} va en {Math.round((alertSummary.usage ?? 0) * 100)}% de su límite.</p>
              </>
            ) : (
              <>
                <FiCheckCircle aria-hidden="true" className="mt-0.5 shrink-0 text-emerald-500" size={16} />
                <p>Vas dentro de los límites configurados.</p>
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
