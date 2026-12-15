import Link from "next/link";
import { FiAlertTriangle, FiArrowRight, FiCheckCircle, FiRepeat, FiTrendingDown } from "react-icons/fi";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { CashTransaction } from "@/lib/finance/types";
import type { CajaChileBudgetOverview } from "@/lib/finance/caja-chile-budgets";
import type { CajaChileRecurringOverview } from "@/lib/finance/caja-chile-recurring";
import type { CajaChileAlertSettings } from "@/lib/finance/caja-chile-alert-settings";
import { buildCajaChileMonthlySnapshot } from "./caja-chile-metrics";

function todayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

type Priority = {
  icon: typeof FiAlertTriangle;
  tone: "rose" | "amber" | "blue";
  title: string;
  detail: string;
  href: string;
  action: string;
};

export default function CajaChileActionPanel({
  transactions,
  budgetOverview,
  recurringOverview,
  settings,
}: {
  transactions: CashTransaction[];
  budgetOverview: CajaChileBudgetOverview | null;
  recurringOverview: CajaChileRecurringOverview | null;
  settings: CajaChileAlertSettings;
}) {
  const snapshot = buildCajaChileMonthlySnapshot(transactions);
  const priorities: Priority[] = [];
  const dueRecurring = recurringOverview?.occurrences.filter((item) => item.status === "pending" && item.occurrenceOn <= todayIso()) ?? [];

  if (settings.deficitAlertEnabled && snapshot && snapshot.saldo < 0) {
    priorities.push({ icon: FiTrendingDown, tone: "rose", title: "El flujo del periodo está en déficit", detail: "Los gastos registrados superan los ingresos. Revisa las categorías principales y los movimientos recientes.", href: "/caja-chile#transacciones", action: "Revisar flujo" });
  }
  if (settings.budgetAlertEnabled && budgetOverview?.alerts[0]) {
    const alert = budgetOverview.alerts[0];
    const others = budgetOverview.alerts.length - 1;
    priorities.push({ icon: FiAlertTriangle, tone: alert.usage && alert.usage >= 1 ? "rose" : "amber", title: `${alert.name} requiere atención`, detail: `${Math.round((alert.usage ?? 0) * 100)}% de su límite mensual ya fue utilizado.${others > 0 ? ` Otras ${others} ${others === 1 ? "categoría también supera" : "categorías también superan"} el ${settings.budgetThresholdPct}%.` : ""}`, href: "/caja-chile/presupuestos", action: "Ver presupuesto" });
  }
  if (settings.recurringAlertEnabled && dueRecurring.length > 0) {
    priorities.push({ icon: FiRepeat, tone: "blue", title: `${dueRecurring.length} movimiento${dueRecurring.length === 1 ? "" : "s"} recurrente${dueRecurring.length === 1 ? "" : "s"} por registrar`, detail: "Confirma solo los que ya ocurrieron para crear el movimiento real sin duplicados.", href: "/caja-chile/recurrentes", action: "Abrir calendario" });
  }

  return <section aria-labelledby="priorities-title" className="rounded-3xl border bg-card p-5 shadow-sm sm:p-6">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">Decisiones del día</p><h2 id="priorities-title" className="mt-1 text-lg font-bold">Prioridades de Caja Chile</h2></div>{priorities.length === 0 && <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400"><FiCheckCircle aria-hidden="true" size={14} />Sin alertas críticas</span>}</div>
    {priorities.length === 0 ? <p className="mt-4 text-sm leading-6 text-muted-foreground">El flujo registrado, los presupuestos configurados y los movimientos recurrentes no requieren una acción inmediata. <Link href="/caja-chile/alertas" className="font-medium underline underline-offset-4">Ajustar alertas</Link>.</p> : <ul className="mt-5 divide-y">{priorities.map((priority) => { const Icon = priority.icon; const tone = priority.tone === "rose" ? "border-rose-500/25 bg-rose-500/[0.05] text-rose-600 dark:text-rose-400" : priority.tone === "amber" ? "border-amber-500/25 bg-amber-500/[0.05] text-amber-600 dark:text-amber-400" : "border-sky-500/25 bg-sky-500/[0.05] text-sky-700 dark:text-sky-400"; return <li key={priority.title} className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"><div className="flex min-w-0 gap-3"><span aria-hidden="true" className={cn("flex size-9 shrink-0 items-center justify-center rounded-xl border", tone)}><Icon size={17} /></span><div><p className="text-sm font-semibold">{priority.title}</p><p className="mt-1 text-sm leading-5 text-muted-foreground">{priority.detail}</p></div></div><Link href={priority.href} className={buttonVariants({ variant: "outline", size: "sm", className: "min-h-10 shrink-0" })}>{priority.action}<FiArrowRight aria-hidden="true" className="ml-2" size={14} /></Link></li>; })}</ul>}
  </section>;
}
