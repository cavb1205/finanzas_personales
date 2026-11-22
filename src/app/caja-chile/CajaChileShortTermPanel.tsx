import { FiActivity, FiArrowDownRight, FiCalendar, FiCheckCircle, FiTrendingDown, FiTrendingUp } from "react-icons/fi";
import { formatCLP } from "@/lib/format";
import type { CashTransaction } from "@/lib/finance/types";
import type { CajaChileBudgetOverview } from "@/lib/finance/caja-chile-budgets";
import { cn } from "@/lib/utils";
import { buildCajaChileShortTermSnapshot } from "./caja-chile-metrics";

function FlowLine({ ingresos, gastos, saldo }: { ingresos: number; gastos: number; saldo: number }) {
  return (
    <div className="mt-4 grid grid-cols-3 gap-2 border-t pt-3 text-xs">
      <div><p className="text-muted-foreground">Ingresos</p><p className="mt-1 font-mono font-semibold text-emerald-700 dark:text-emerald-400">+{formatCLP(ingresos)}</p></div>
      <div><p className="text-muted-foreground">Gastos</p><p className="mt-1 font-mono font-semibold text-rose-700 dark:text-rose-400">−{formatCLP(gastos)}</p></div>
      <div><p className="text-muted-foreground">Flujo neto</p><p className={cn("mt-1 font-mono font-semibold", saldo >= 0 ? "text-emerald-700 dark:text-emerald-400" : "text-rose-700 dark:text-rose-400")}>{saldo >= 0 ? "+" : "−"}{formatCLP(Math.abs(saldo))}</p></div>
    </div>
  );
}

function WeekComparison({ change }: { change: number | null }) {
  if (change === null) return <p className="mt-3 text-xs leading-5 text-muted-foreground">Sin gasto comparable en el mismo tramo de la semana anterior.</p>;
  const isHigher = change > 0;
  const Icon = isHigher ? FiTrendingUp : FiTrendingDown;
  return <p className={cn("mt-3 flex items-start gap-1.5 text-xs leading-5", isHigher ? "text-rose-700 dark:text-rose-400" : "text-emerald-700 dark:text-emerald-400")}><Icon aria-hidden="true" className="mt-0.5 shrink-0" size={14} />{isHigher ? "+" : ""}{Math.round(change * 100)}% de gasto frente al mismo tramo anterior.</p>;
}

export default function CajaChileShortTermPanel({
  transactions,
  budgetOverview,
}: {
  transactions: CashTransaction[];
  budgetOverview: CajaChileBudgetOverview | null;
}) {
  const snapshot = buildCajaChileShortTermSnapshot(transactions, budgetOverview);
  const { today, week, budgetPacing } = snapshot;

  return (
    <section aria-labelledby="control-corto-title" className="rounded-3xl border bg-card p-5 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground"><FiActivity aria-hidden="true" size={14} />Control corto</div>
          <h2 id="control-corto-title" className="mt-1 text-lg font-bold">Hoy y esta semana</h2>
          <p className="mt-1 text-sm text-muted-foreground">Movimientos reales registrados en Caja Chile.</p>
        </div>
        <span className="inline-flex items-center gap-2 rounded-full border bg-background px-3 py-1.5 text-xs font-medium text-muted-foreground"><FiCalendar aria-hidden="true" size={14} />Chile · {today.label}</span>
      </div>

      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <article className="rounded-2xl border border-rose-500/20 bg-rose-500/[0.04] p-4">
          <div className="flex items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">Hoy</p><p className="mt-1 text-sm font-medium">{today.label}</p></div><FiArrowDownRight aria-hidden="true" className="text-rose-600 dark:text-rose-400" size={19} /></div>
          <p className="mt-5 font-mono text-3xl font-bold tracking-tight text-rose-700 dark:text-rose-400">{formatCLP(today.gastos)}</p>
          <p className="mt-1 text-sm text-muted-foreground">gastados · {today.movementCount} mov.{today.movementCount === 1 ? "" : "s"}</p>
          <FlowLine ingresos={today.ingresos} gastos={today.gastos} saldo={today.saldo} />
          <p className="mt-3 min-h-5 text-xs leading-5 text-muted-foreground">{today.largestExpense ? <>Mayor gasto: <span className="font-medium text-foreground">{today.largestExpense.description}</span> · {formatCLP(today.largestExpense.amount)}</> : "Aún no hay gastos registrados hoy."}</p>
        </article>

        <article className="rounded-2xl border border-sky-500/20 bg-sky-500/[0.04] p-4">
          <div className="flex items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">Esta semana</p><p className="mt-1 text-sm font-medium">{week.label}</p></div><FiTrendingUp aria-hidden="true" className="text-sky-700 dark:text-sky-400" size={19} /></div>
          <p className="mt-5 font-mono text-3xl font-bold tracking-tight text-rose-700 dark:text-rose-400">{formatCLP(week.gastos)}</p>
          <p className="mt-1 text-sm text-muted-foreground">gastados · {week.movementCount} mov.{week.movementCount === 1 ? "" : "s"}</p>
          <FlowLine ingresos={week.ingresos} gastos={week.gastos} saldo={week.saldo} />
          <div className="mt-3 min-h-5"><WeekComparison change={week.gastoVsPreviousComparable} />{week.primaryCategory && <p className="mt-1 text-xs text-muted-foreground">Principal categoría: {week.primaryCategory}.</p>}</div>
        </article>
      </div>

      {budgetPacing ? (
        <aside className={cn("mt-4 flex gap-3 rounded-2xl border p-4", budgetPacing.differenceAgainstPace > 0 ? "border-amber-500/25 bg-amber-500/[0.05]" : "border-emerald-500/25 bg-emerald-500/[0.05]")} aria-label="Ritmo de presupuesto mensual">
          {budgetPacing.differenceAgainstPace > 0 ? <FiTrendingUp aria-hidden="true" className="mt-0.5 shrink-0 text-amber-600 dark:text-amber-400" size={17} /> : <FiCheckCircle aria-hidden="true" className="mt-0.5 shrink-0 text-emerald-700 dark:text-emerald-400" size={17} />}
          <div><p className="text-sm font-semibold">Ritmo de presupuesto</p><p className="mt-1 text-sm leading-6 text-muted-foreground">{budgetPacing.differenceAgainstPace > 0 ? <>Vas {formatCLP(budgetPacing.differenceAgainstPace)} por encima del ritmo proporcional del mes.</> : <>Vas {formatCLP(Math.abs(budgetPacing.differenceAgainstPace))} por debajo del ritmo proporcional del mes.</>} A día {budgetPacing.daysElapsed}, la referencia es {formatCLP(budgetPacing.expectedSpent)} de {formatCLP(budgetPacing.totalLimit)} configurados.</p></div>
        </aside>
      ) : null}
    </section>
  );
}
