import { FiActivity, FiArrowDownRight, FiArrowUpRight, FiCheckCircle, FiInfo, FiUsers } from "react-icons/fi";
import { loansRepository } from "@/lib/loans/repository";
import type { LoanPersonSummary } from "@/lib/loans/types";
import { formatCOP } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import PrestamosDetalle from "./PrestamosDetalle";
import PrestamosCrud from "./PrestamosCrud";

export const dynamic = "force-dynamic";

function relationLabel(direction: LoanPersonSummary["direction"]): string {
  return direction === "receivable" ? "Me deben" : "Yo debo";
}

function SummaryCard({ summary }: { summary: LoanPersonSummary }) {
  const settled = summary.saldoPendiente <= 0;
  const percentage = summary.totalPrestado > 0 ? Math.min(100, Math.max(0, summary.totalAbonado / summary.totalPrestado * 100)) : 0;
  return (
    <article className="rounded-2xl border bg-card p-4 shadow-sm transition-colors hover:border-slate-300 dark:hover:border-white/20">
      <div className="flex items-start justify-between gap-3"><div className="min-w-0"><h3 className="truncate font-semibold">{summary.persona}</h3><p className="mt-1 text-xs text-muted-foreground">{relationLabel(summary.direction)} · {summary.movimientos} movimiento{summary.movimientos === 1 ? "" : "s"}</p></div><Badge variant="outline" className={settled ? "border-emerald-500/30 text-emerald-600 dark:text-emerald-300" : "border-amber-500/30 text-amber-600 dark:text-amber-300"}>{settled ? "Saldado" : "Activo"}</Badge></div>
      <div className="mt-5 grid grid-cols-2 gap-3 text-sm"><div><p className="text-xs text-muted-foreground">Prestado</p><p className="mt-1 font-mono font-semibold">{formatCOP(summary.totalPrestado)}</p></div><div><p className="text-xs text-muted-foreground">Abonado</p><p className="mt-1 font-mono font-semibold text-emerald-600 dark:text-emerald-300">{formatCOP(summary.totalAbonado)}</p></div></div>
      <div className="mt-4"><div className="flex items-center justify-between text-xs"><span className="text-muted-foreground">Progreso</span><span className={settled ? "text-emerald-600 dark:text-emerald-300" : "text-amber-600 dark:text-amber-300"}>{percentage.toFixed(0)}%</span></div><div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted"><div className={cn("h-full rounded-full transition-all", settled ? "bg-emerald-500" : "bg-amber-500")} style={{ width: `${percentage}%` }} /></div></div>
      <div className="mt-4 flex items-center justify-between border-t pt-3"><span className="text-xs text-muted-foreground">Saldo pendiente</span><span className={cn("font-mono text-sm font-bold", settled ? "text-emerald-600 dark:text-emerald-300" : "text-amber-600 dark:text-amber-300")}>{formatCOP(Math.max(0, summary.saldoPendiente))}</span></div>
    </article>
  );
}

function MetricCard({ label, value, detail, tone, icon }: { label: string; value: string; detail: string; tone: "sky" | "amber" | "emerald"; icon: React.ReactNode }) {
  const colors = { sky: "border-sky-500/20 bg-sky-500/[0.06] text-sky-700 dark:text-sky-300", amber: "border-amber-500/20 bg-amber-500/[0.06] text-amber-700 dark:text-amber-300", emerald: "border-emerald-500/20 bg-emerald-500/[0.06] text-emerald-700 dark:text-emerald-300" };
  return <article className={cn("rounded-2xl border p-4", colors[tone])}><div className="flex items-center justify-between gap-3"><p className="text-xs font-semibold uppercase tracking-[0.13em] text-muted-foreground">{label}</p><span aria-hidden="true">{icon}</span></div><p className="mt-3 font-mono text-2xl font-bold tracking-tight">{value}</p><p className="mt-1 text-xs text-muted-foreground">{detail}</p></article>;
}

export default async function PrestamosPage() {
  const ledger = await loansRepository.getLedger();
  const activePeople = new Set(ledger.resumen.filter((item) => item.saldoPendiente > 0).map((item) => item.persona.toLocaleLowerCase("es"))).size;
  const sourceLabel = ledger.dataSource === "postgres" ? "PostgreSQL" : "Google Sheets · respaldo";

  return (
    <div className="space-y-8">
      <section className="relative overflow-hidden rounded-[1.75rem] bg-slate-950 px-5 py-6 text-white shadow-xl shadow-slate-950/10 sm:px-8 sm:py-8"><div className="pointer-events-none absolute -right-24 -top-28 h-72 w-72 rounded-full bg-sky-400/15 blur-3xl" /><div className="pointer-events-none absolute bottom-0 left-1/3 h-32 w-80 bg-emerald-400/10 blur-3xl" /><div className="relative space-y-7"><div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between"><div><div className="mb-3 flex flex-wrap items-center gap-2"><span className="rounded-full border border-white/10 bg-white/10 px-3 py-1.5 text-xs font-medium text-slate-200">COP · Colombia</span><span className="text-xs text-slate-400">Fuente: {sourceLabel}</span></div><div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-slate-400"><FiUsers aria-hidden="true" size={14} />Control familiar</div><h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">Préstamos</h1><p className="mt-2 max-w-xl text-sm leading-6 text-slate-400">Registra quién te debe o a quién le debes, con principal y abonos, sin intereses ni vencimientos.</p></div><div className="flex items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.06] px-4 py-3 text-sm text-slate-300"><FiActivity aria-hidden="true" size={17} className="text-sky-300" /><span>{activePeople} persona{activePeople === 1 ? "" : "s"} con saldo pendiente</span></div></div><div className="grid gap-3 sm:grid-cols-3"><MetricCard label="Me deben" value={formatCOP(ledger.totalPorCobrar)} detail="Saldo por cobrar" tone="sky" icon={<FiArrowUpRight size={18} />} /><MetricCard label="Yo debo" value={formatCOP(ledger.totalPorPagar)} detail="Saldo por pagar" tone="amber" icon={<FiArrowDownRight size={18} />} /><MetricCard label="Posición neta" value={formatCOP(ledger.flujoNeto)} detail={`${ledger.movimientos.length} movimientos registrados`} tone={ledger.flujoNeto >= 0 ? "emerald" : "amber"} icon={<FiCheckCircle size={18} />} /></div></div></section>

      <aside className="flex gap-3 rounded-2xl border border-sky-500/20 bg-sky-500/[0.04] px-4 py-3 text-sm" aria-label="Alcance del módulo"><FiInfo aria-hidden="true" className="mt-0.5 shrink-0 text-sky-600 dark:text-sky-300" size={17} /><p className="leading-6 text-muted-foreground">Este módulo controla las obligaciones familiares en Colombia. Por ahora no modifica automáticamente Caja Colombia; así evitamos duplicar movimientos de dinero real.</p></aside>

      <section><div className="mb-4"><p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">Situación por persona</p><h2 className="mt-1 text-lg font-semibold">Cuentas abiertas e históricas</h2></div>{ledger.resumen.length === 0 ? <Card><CardContent className="py-8 text-center text-sm text-muted-foreground">Aún no hay personas registradas.</CardContent></Card> : <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{ledger.resumen.map((summary) => <SummaryCard key={`${summary.persona}-${summary.direction}`} summary={summary} />)}</div>}</section>

      <section><Tabs defaultValue="movimientos"><TabsList><TabsTrigger value="movimientos">Movimientos</TabsTrigger><TabsTrigger value="detalle">Detalle por persona</TabsTrigger></TabsList><TabsContent value="movimientos" className="mt-6"><PrestamosCrud movimientos={ledger.movimientos} resumen={ledger.resumen} /></TabsContent><TabsContent value="detalle" className="mt-6"><PrestamosDetalle movimientos={ledger.movimientos} resumen={ledger.resumen} /></TabsContent></Tabs></section>
    </div>
  );
}
