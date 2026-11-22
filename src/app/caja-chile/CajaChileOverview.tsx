import {
  FiActivity,
  FiArrowDownRight,
  FiArrowUpRight,
  FiCalendar,
  FiCheckCircle,
  FiCreditCard,
  FiInfo,
  FiTrendingDown,
  FiTrendingUp,
} from "react-icons/fi";
import type { ReactNode } from "react";
import { formatCLP } from "@/lib/format";
import type { CashTransaction } from "@/lib/finance/types";
import { cn } from "@/lib/utils";
import { buildCajaChileMonthlySnapshot, type MoneyScope } from "./caja-chile-metrics";

const scopeLabels: Record<MoneyScope, string> = {
  personal: "Personal",
  work: "Trabajo",
  shared: "Compartido",
};

const scopeColors: Record<MoneyScope, string> = {
  personal: "bg-sky-500",
  work: "bg-violet-500",
  shared: "bg-amber-500",
};

const categoryColors = ["bg-rose-500", "bg-orange-500", "bg-amber-500", "bg-sky-500", "bg-violet-500"];

function CompactMetric({
  label,
  value,
  description,
  tone,
  icon,
}: {
  label: string;
  value: string;
  description: string;
  tone: "income" | "expense" | "neutral";
  icon: ReactNode;
}) {
  const toneClasses = {
    income: "border-emerald-300/20 bg-emerald-300/10 text-emerald-100",
    expense: "border-rose-300/20 bg-rose-300/10 text-rose-100",
    neutral: "border-white/10 bg-white/[0.06] text-white",
  };

  return (
    <article className={cn("rounded-2xl border p-4", toneClasses[tone])}>
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-400">{label}</p>
        <span aria-hidden="true" className="opacity-75">{icon}</span>
      </div>
      <p className="mt-3 font-mono text-xl font-bold tracking-tight sm:text-2xl">{value}</p>
      <p className="mt-1 text-xs leading-5 text-slate-400">{description}</p>
    </article>
  );
}

function ScopeRow({ scope, amount, share }: { scope: MoneyScope; amount: number; share: number }) {
  const percent = Math.round(share * 100);
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3 text-sm">
        <div className="flex min-w-0 items-center gap-2">
          <span aria-hidden="true" className={cn("size-2.5 shrink-0 rounded-full", scopeColors[scope])} />
          <span className="font-medium">{scopeLabels[scope]}</span>
        </div>
        <span className="font-mono text-xs text-muted-foreground">{formatCLP(amount)} · {percent}%</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-muted">
        <div className={cn("h-full rounded-full", scopeColors[scope])} style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

export default function CajaChileOverview({ transactions }: { transactions: CashTransaction[] }) {
  const snapshot = buildCajaChileMonthlySnapshot(transactions);
  if (!snapshot) return null;

  const primaryCategory = snapshot.categories[0];
  const remainingDays = snapshot.period.daysInMonth - snapshot.period.daysElapsed;
  const isPositiveBalance = snapshot.saldo >= 0;
  const spendChange = snapshot.gastoVsPeriodoAnterior;

  return (
    <section aria-labelledby="pulso-mensual-title" className="space-y-5">
      <div className="relative overflow-hidden rounded-[1.75rem] bg-slate-950 px-5 py-6 text-white shadow-xl shadow-slate-950/10 sm:px-8 sm:py-8">
        <div className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-rose-400/15 blur-3xl" />
        <div className="pointer-events-none absolute bottom-0 left-1/3 h-32 w-80 bg-sky-400/10 blur-3xl" />
        <div className="relative space-y-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="mb-3 flex flex-wrap items-center gap-2"><span className="rounded-full border border-white/10 bg-white/10 px-3 py-1.5 text-xs font-medium text-slate-200">CLP · Flujo diario</span><span className="text-xs text-slate-400">Fuente: PostgreSQL</span></div>
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">
                <FiActivity aria-hidden="true" size={14} />
                Pulso financiero
              </div>
              <h2 id="pulso-mensual-title" className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">
                {snapshot.period.label}
              </h2>
            </div>
            <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-300">
              <FiCalendar aria-hidden="true" size={14} />
              {snapshot.period.isCurrentMonth
                ? `${snapshot.period.daysElapsed} de ${snapshot.period.daysInMonth} días`
                : "Periodo cerrado"}
            </div>
          </div>
          <div className="grid gap-4 lg:grid-cols-[1.3fr_.7fr]">
            <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-5 sm:p-6">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-medium uppercase tracking-[0.16em] text-slate-400">{snapshot.period.isCurrentMonth ? "Periodo actual" : "Periodo cerrado"}</p>
                  <p className="mt-3 text-sm text-slate-300">{isPositiveBalance ? "Excedente del periodo" : "Déficit del periodo"}</p>
                </div>
                <span className={cn("flex h-10 w-10 items-center justify-center rounded-xl", isPositiveBalance ? "bg-emerald-400/15 text-emerald-300" : "bg-rose-400/15 text-rose-300")}>
                  {isPositiveBalance ? <FiCheckCircle aria-hidden="true" size={19} /> : <FiTrendingDown aria-hidden="true" size={19} />}
                </span>
              </div>
              <p className={cn("mt-1 font-mono text-3xl font-semibold tracking-tight sm:text-4xl", isPositiveBalance ? "text-emerald-300" : "text-rose-300")}>{formatCLP(snapshot.saldo)}</p>
              <div className="mt-5 grid grid-cols-2 gap-4 border-t border-white/10 pt-4 sm:grid-cols-3">
                <div><p className="text-xs text-slate-500">Ingresos</p><p className="mt-1 font-mono text-sm text-white">{formatCLP(snapshot.ingresos)}</p></div>
                <div><p className="text-xs text-slate-500">Gastos</p><p className="mt-1 font-mono text-sm text-rose-200">{formatCLP(snapshot.gastos)}</p></div>
                <div className="col-span-2 sm:col-span-1"><p className="text-xs text-slate-500">Tasa de ahorro</p><p className="mt-1 font-mono text-sm text-amber-200">{snapshot.ahorroRate === null ? "—" : `${(snapshot.ahorroRate * 100).toFixed(1)}%`}</p></div>
              </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-5">
              <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.16em] text-slate-400"><FiCalendar aria-hidden="true" size={14} /> Corte del periodo</div>
              <div className="mt-5 space-y-4">
                <div><p className="text-2xl font-semibold text-white">{snapshot.period.isCurrentMonth ? `${snapshot.period.daysElapsed}/${snapshot.period.daysInMonth}` : "Cerrado"}</p><p className="mt-1 text-sm text-slate-400">{snapshot.period.isCurrentMonth ? "días transcurridos" : "sin nuevos movimientos esperados"}</p></div>
                <div className="border-t border-white/10 pt-3"><p className="text-sm text-slate-400">Ritmo de gasto</p><p className="mt-1 font-mono text-lg font-semibold text-white">{formatCLP(Math.round(snapshot.gastoDiario))}<span className="ml-1 text-xs font-normal text-slate-500">/ día</span></p></div>
              </div>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <CompactMetric
              label="Ingresos"
              value={formatCLP(snapshot.ingresos)}
              description="Entradas registradas"
              tone="income"
              icon={<FiArrowUpRight size={18} />}
            />
            <CompactMetric
              label="Gastos"
              value={formatCLP(snapshot.gastos)}
              description={spendChange === null ? "Sin comparación previa" : `${spendChange >= 0 ? "+" : ""}${(spendChange * 100).toFixed(0)}% vs. periodo anterior`}
              tone="expense"
              icon={<FiArrowDownRight size={18} />}
            />
            <CompactMetric
              label="Ritmo diario"
              value={formatCLP(Math.round(snapshot.gastoDiario))}
              description={snapshot.period.isCurrentMonth ? `${remainingDays} días por delante` : "Promedio del periodo"}
              tone="neutral"
              icon={<FiTrendingUp size={18} />}
            />
          </div>
        </div>
      </div>

      <aside className={cn("flex gap-3 rounded-2xl border px-4 py-3 text-sm", isPositiveBalance ? "border-emerald-500/20 bg-emerald-500/[0.04]" : "border-rose-500/20 bg-rose-500/[0.04]") } aria-label="Cómo interpretar el flujo del periodo">
        <FiInfo aria-hidden="true" className={cn("mt-0.5 shrink-0", isPositiveBalance ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400")} size={17} />
        <p className="leading-6 text-muted-foreground">
          {isPositiveBalance
            ? "Este excedente muestra lo que el flujo del mes dejó después de gastos registrados. Puede orientarte para ahorrar o invertir, pero no representa efectivo ni saldo bancario disponible para prestar."
            : "Este déficit muestra que los gastos registrados superan los ingresos del periodo. Revisa las categorías principales y los presupuestos antes de asumir nuevos compromisos."}
        </p>
      </aside>

      <div className="grid gap-5 xl:grid-cols-[1.35fr_0.9fr]">
        <section aria-labelledby="gastos-categoria-title" className="rounded-3xl border bg-card p-5 shadow-sm sm:p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">Distribución</p>
              <h3 id="gastos-categoria-title" className="mt-1 text-lg font-bold">¿En qué se fue el dinero?</h3>
            </div>
            {primaryCategory && (
              <span className="rounded-full bg-rose-500/10 px-3 py-1 text-xs font-semibold text-rose-700 dark:text-rose-400">
                Principal: {primaryCategory.name}
              </span>
            )}
          </div>

          {snapshot.categories.length === 0 ? (
            <p className="mt-8 rounded-2xl bg-muted/50 p-4 text-sm text-muted-foreground">Aún no hay gastos en este periodo.</p>
          ) : (
            <ol className="mt-6 space-y-4">
              {snapshot.categories.slice(0, 5).map((category, index) => {
                const percent = Math.round(category.share * 100);
                return (
                  <li key={category.name}>
                    <div className="flex items-baseline justify-between gap-3">
                      <div className="min-w-0">
                        <span className="text-sm font-semibold">{category.name}</span>
                        <span className="ml-2 text-xs text-muted-foreground">{category.count} mov.</span>
                      </div>
                      <span className="shrink-0 font-mono text-sm font-semibold">{formatCLP(category.amount)}</span>
                    </div>
                    <div className="mt-2 flex items-center gap-3">
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                        <div className={cn("h-full rounded-full", categoryColors[index])} style={{ width: `${percent}%` }} />
                      </div>
                      <span className="w-9 text-right text-xs font-medium text-muted-foreground">{percent}%</span>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </section>

        <section aria-labelledby="ambito-title" className="rounded-3xl border bg-card p-5 shadow-sm sm:p-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">Origen del gasto</p>
            <h3 id="ambito-title" className="mt-1 text-lg font-bold">Ámbitos de dinero</h3>
          </div>
          <div className="mt-6 space-y-5">
            {snapshot.scopes.map((scope) => (
              <ScopeRow key={scope.scope} {...scope} />
            ))}
          </div>
        </section>
      </div>

      <section aria-labelledby="movimientos-recientes-title" className="rounded-3xl border bg-card p-5 shadow-sm sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">Actividad</p>
            <h3 id="movimientos-recientes-title" className="mt-1 text-lg font-bold">Últimos movimientos</h3>
          </div>
          <FiCreditCard aria-hidden="true" className="text-muted-foreground" size={19} />
        </div>
        <div className="mt-5 divide-y">
          {snapshot.recentTransactions.map((transaction) => {
            const isExpense = transaction.gasto > 0;
            const amount = isExpense ? transaction.gasto : transaction.ingreso;
            return (
              <div key={`${transaction.rowIndex ?? transaction.fecha}-${transaction.descripcion}`} className="flex min-h-14 items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{transaction.descripcion || "Sin descripción"}</p>
                  <p className="mt-0.5 truncate text-xs text-muted-foreground">{transaction.fecha} · {transaction.categoria} · {scopeLabels[transaction.moneyScope ?? "personal"]}</p>
                </div>
                <p className={cn("shrink-0 font-mono text-sm font-bold", isExpense ? "text-rose-600 dark:text-rose-400" : "text-emerald-700 dark:text-emerald-400")}>
                  {isExpense ? "−" : "+"}{formatCLP(amount)}
                </p>
              </div>
            );
          })}
        </div>
      </section>
    </section>
  );
}
