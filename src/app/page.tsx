import Link from "next/link";
import {
  FiActivity,
  FiArrowDownRight,
  FiArrowUpRight,
  FiBriefcase,
  FiCalendar,
  FiCheckCircle,
  FiChevronRight,
  FiClock,
  FiDollarSign,
  FiGlobe,
  FiHome,
  FiLink,
  FiTruck,
  FiUsers,
} from "react-icons/fi";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { formatCLP, formatCOP, formatNumber, formatUSD } from "@/lib/format";
import { cashLedgerRepository } from "@/lib/finance";
import { getTreasuryDashboardSummary } from "@/lib/finance/cash-reconciliation";
import { getBusetaSnapshot } from "@/lib/finance/busetas";
import { getPortfolioSnapshot } from "@/lib/finance/portfolio";
import { loansRepository } from "@/lib/loans/repository";
import { realEstateRepository } from "@/lib/real-estate/repository";
import DashboardCharts from "./DashboardCharts";

export const dynamic = "force-dynamic";

type Tone = "positive" | "negative" | "warning" | "neutral";

const toneClasses: Record<Tone, { text: string; border: string; background: string; icon: string }> = {
  positive: { text: "text-emerald-700 dark:text-emerald-300", border: "border-emerald-500/25", background: "bg-emerald-500/10", icon: "bg-emerald-400/15 text-emerald-300" },
  negative: { text: "text-rose-700 dark:text-rose-300", border: "border-rose-500/25", background: "bg-rose-500/10", icon: "bg-rose-400/15 text-rose-300" },
  warning: { text: "text-amber-700 dark:text-amber-300", border: "border-amber-500/25", background: "bg-amber-500/10", icon: "bg-amber-400/15 text-amber-300" },
  neutral: { text: "text-foreground", border: "border-border/70", background: "bg-muted/25", icon: "bg-white/10 text-slate-300" },
};

function dateParts(timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const year = parts.find((part) => part.type === "year")?.value ?? "";
  const month = parts.find((part) => part.type === "month")?.value ?? "";
  const day = parts.find((part) => part.type === "day")?.value ?? "";
  return { year, month, day, monthKey: `${year}-${month}`, dayKey: `${year}-${month}-${day}` };
}

function monthKey(fecha: string): string {
  const parts = fecha.includes("/") ? fecha.split("/") : fecha.split("-");
  if (parts.length !== 3) return "";
  return fecha.includes("/") ? `${parts[2]}-${parts[1].padStart(2, "0")}` : `${parts[0]}-${parts[1].padStart(2, "0")}`;
}

function monthLabel(month: string, locale: string): string {
  const [year, value] = month.split("-");
  if (!year || !value) return "este mes";
  return new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" }).format(new Date(Number(year), Number(value) - 1, 1));
}

function dateLabel(fecha: string): string {
  const parts = fecha.includes("/") ? fecha.split("/") : fecha.split("-");
  if (parts.length !== 3) return fecha;
  const [day, month, year] = fecha.includes("/") ? parts : [parts[2], parts[1], parts[0]];
  return `${day}/${month}/${year}`;
}

function HeroMetric({ label, value, detail, tone = "neutral" }: { label: string; value: string; detail: string; tone?: Tone }) {
  const classes = toneClasses[tone];
  return (
    <article className={cn("rounded-2xl border p-4", classes.border, classes.background)}>
      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">{label}</p>
      <p className={cn("mt-3 font-mono text-xl font-bold tracking-tight sm:text-2xl", tone === "neutral" ? "text-white" : classes.text)}>{value}</p>
      <p className="mt-1 text-xs leading-5 text-slate-400">{detail}</p>
    </article>
  );
}

function ActionLink({ href, icon: Icon, label, detail, tone = "neutral" }: { href: string; icon: typeof FiActivity; label: string; detail: string; tone?: Tone }) {
  const classes = toneClasses[tone];
  return (
    <Link href={href} className="group flex min-h-16 items-center gap-3 rounded-2xl border bg-card p-3 transition-colors hover:border-primary/40 hover:bg-muted/40">
      <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-xl", classes.icon)}><Icon aria-hidden="true" size={18} /></span>
      <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{label}</span><span className="mt-0.5 block truncate text-xs text-muted-foreground">{detail}</span></span>
      <FiChevronRight aria-hidden="true" className="shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
    </Link>
  );
}

function ModuleCard({ href, icon: Icon, title, eyebrow, value, detail, tone = "neutral", footer }: { href: string; icon: typeof FiActivity; title: string; eyebrow: string; value: string; detail: string; tone?: Tone; footer?: string }) {
  const classes = toneClasses[tone];
  return (
    <Link href={href} className="group block">
      <Card className={cn("h-full border-border/70 bg-card/80 shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary/35 hover:shadow-md", classes.border)}>
        <CardContent className="flex h-full flex-col p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div><p className="text-[11px] font-semibold uppercase tracking-[0.13em] text-muted-foreground">{eyebrow}</p><h2 className="mt-1 text-base font-semibold">{title}</h2></div>
            <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-xl", classes.icon)}><Icon aria-hidden="true" size={17} /></span>
          </div>
          <p className={cn("mt-5 font-mono text-2xl font-bold tracking-tight", classes.text)}>{value}</p>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">{detail}</p>
          <div className="mt-4 flex items-center justify-between border-t pt-3 text-xs text-muted-foreground"><span>{footer ?? "Abrir módulo"}</span><FiChevronRight aria-hidden="true" className="transition-transform group-hover:translate-x-0.5" /></div>
        </CardContent>
      </Card>
    </Link>
  );
}

function AttentionItem({ href, icon: Icon, title, detail, tone }: { href: string; icon: typeof FiActivity; title: string; detail: string; tone: Tone }) {
  const classes = toneClasses[tone];
  return (
    <Link href={href} className={cn("group flex items-start gap-3 rounded-2xl border p-4 transition-colors hover:bg-muted/40", classes.border, classes.background)}>
      <span className={cn("mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl", classes.icon)}><Icon aria-hidden="true" size={17} /></span>
      <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{title}</span><span className="mt-1 block text-xs leading-5 text-muted-foreground">{detail}</span></span>
      <FiChevronRight aria-hidden="true" className="mt-1 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
    </Link>
  );
}

function RecentMovement({ fecha, category, description, amount, isIncome }: { fecha: string; category: string; description: string; amount: string; isIncome: boolean }) {
  return (
    <li className="flex items-center gap-3 border-b py-3 last:border-0">
      <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-lg", isIncome ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" : "bg-rose-500/10 text-rose-600 dark:text-rose-400")}>
        {isIncome ? <FiArrowUpRight aria-hidden="true" size={15} /> : <FiArrowDownRight aria-hidden="true" size={15} />}
      </span>
      <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{description || "Sin descripción"}</span><span className="mt-0.5 block truncate text-xs text-muted-foreground">{fecha} · {category}</span></span>
      <span className={cn("shrink-0 font-mono text-sm font-semibold", isIncome ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400")}>{isIncome ? "+" : "−"}{amount}</span>
    </li>
  );
}

export default async function Dashboard() {
  const [chile, colombia, treasury, loans, portfolio, inmueble, busetas] = await Promise.all([
    cashLedgerRepository.getCashLedger("chile"),
    cashLedgerRepository.getCashLedger("colombia"),
    getTreasuryDashboardSummary(),
    loansRepository.getLedger(),
    getPortfolioSnapshot(),
    realEstateRepository.getOverview(),
    getBusetaSnapshot(),
  ]);

  const chileNow = dateParts("America/Santiago");
  const colombiaNow = dateParts("America/Bogota");
  const chileMonthTransactions = chile.transactions.filter((transaction) => monthKey(transaction.fecha) === chileNow.monthKey);
  const colombiaMonthTransactions = colombia.transactions.filter((transaction) => monthKey(transaction.fecha) === colombiaNow.monthKey);
  const chileMonthIncome = chileMonthTransactions.reduce((sum, transaction) => sum + transaction.ingreso, 0);
  const chileMonthExpense = chileMonthTransactions.reduce((sum, transaction) => sum + transaction.gasto, 0);
  const chileMonthBalance = chileMonthIncome - chileMonthExpense;
  const colombiaMonthIncome = colombiaMonthTransactions.reduce((sum, transaction) => sum + transaction.ingreso, 0);
  const colombiaMonthExpense = colombiaMonthTransactions.reduce((sum, transaction) => sum + transaction.gasto, 0);
  const colombiaMonthBalance = colombiaMonthIncome - colombiaMonthExpense;
  const busetaMonthEntries = busetas.entries.filter((entry) => entry.status === "confirmed" && monthKey(entry.fecha) === colombiaNow.monthKey);
  const busetaMonthNet = busetaMonthEntries.reduce((sum, entry) => sum + entry.netoTotal, 0);
  const activeLoans = loans.resumen.filter((person) => person.direction === "receivable" && person.saldoPendiente > 0);
  const topLoan = activeLoans.toSorted((left, right) => right.saldoPendiente - left.saldoPendiente)[0];
  const recentMovements = chile.transactions.slice(0, 5);

  const attention: Array<{ href: string; icon: typeof FiActivity; title: string; detail: string; tone: Tone }> = [];
  if (treasury.unpaidPayroll > 0) attention.push({ href: "/cuadre-caja/sueldos", icon: FiUsers, title: "Sueldos pendientes de pago", detail: `${formatCLP(treasury.unpaidPayroll)} devengados reducen el disponible neto.`, tone: "warning" });
  if (busetas.pendingCount > 0) attention.push({ href: "/busetas", icon: FiTruck, title: "Reportes de Busetas por revisar", detail: `${busetas.pendingCount} reporte${busetas.pendingCount === 1 ? "" : "s"} pendiente${busetas.pendingCount === 1 ? "" : "s"} no entra${busetas.pendingCount === 1 ? "" : "n"} en el resultado.`, tone: "warning" });
  if (inmueble?.overdueAmount && inmueble.overdueAmount > 0) attention.push({ href: "/inmueble", icon: FiHome, title: "Cuota de inmueble vencida", detail: `${formatCOP(inmueble.overdueAmount)} requieren seguimiento en Fortezza.`, tone: "negative" });
  if (chileMonthBalance < 0) attention.push({ href: "/caja-chile", icon: FiArrowDownRight, title: "Caja Chile va en déficit", detail: `${formatCLP(Math.abs(chileMonthBalance))} más de gastos que ingresos en ${monthLabel(chileNow.monthKey, "es-CL")}.`, tone: "negative" });

  const headline = attention.length > 0 ? "Hay decisiones pendientes." : chileMonthBalance >= 0 ? "Vas con el control de tu dinero." : "El mes necesita una revisión.";
  const todayLabel = new Intl.DateTimeFormat("es-CL", { timeZone: "America/Santiago", day: "numeric", month: "long", year: "numeric" }).format(new Date());

  return (
    <div className="space-y-6 pb-4 sm:space-y-8">
      <section className="relative overflow-hidden rounded-[1.75rem] bg-slate-950 px-5 py-6 text-white shadow-xl shadow-slate-950/10 sm:px-8 sm:py-8">
        <div className="pointer-events-none absolute -right-24 -top-28 h-72 w-72 rounded-full bg-emerald-400/15 blur-3xl" />
        <div className="pointer-events-none absolute bottom-0 left-1/3 h-36 w-96 bg-sky-400/10 blur-3xl" />
        <div className="relative space-y-7">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <div className="mb-3 flex flex-wrap items-center gap-2"><Badge className="border-white/10 bg-white/10 text-slate-200 hover:bg-white/10">MiCaja · Panorama</Badge><span className="text-xs text-slate-400">{todayLabel}</span></div>
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-slate-400"><FiActivity aria-hidden="true" size={14} /> Panel de control personal</div>
              <h1 className="mt-1 max-w-2xl text-2xl font-semibold tracking-tight sm:text-3xl">{headline}</h1>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">Una lectura ejecutiva para decidir qué revisar hoy, sin mezclar monedas ni confundir flujo diario con dinero disponible para prestar.</p>
            </div>
            <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/5 px-3 py-2.5 text-xs text-slate-300"><span className="flex size-8 items-center justify-center rounded-xl bg-emerald-400/15 text-emerald-300"><FiCheckCircle aria-hidden="true" size={16} /></span><span><strong className="block text-sm text-white">Datos conectados</strong>PostgreSQL · módulos separados</span></div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <HeroMetric label="Disponible para prestar" value={formatCLP(treasury.netLendable)} detail="Cuadre de Caja · CLP neto de sueldos" tone={treasury.netLendable >= 0 ? "positive" : "negative"} />
            <HeroMetric label="Flujo Caja Chile" value={formatCLP(chileMonthBalance)} detail={`${monthLabel(chileNow.monthKey, "es-CL")} · ingreso menos gasto`} tone={chileMonthBalance >= 0 ? "positive" : "negative"} />
            <HeroMetric label="Disponible Colombia" value={formatCOP(colombia.availableBalance ?? 0)} detail="Banco + efectivo registrados · COP" tone="neutral" />
            <HeroMetric label="Capital en posiciones" value={formatUSD(portfolio.summary.capitalInPositions)} detail="Portafolio abierto · USD costo" tone="neutral" />
          </div>
        </div>
      </section>

      <section className="space-y-3" aria-labelledby="quick-actions-title">
        <div className="flex items-end justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">Operación rápida</p><h2 id="quick-actions-title" className="mt-1 text-xl font-bold tracking-tight">¿Qué quieres revisar?</h2></div><span className="hidden text-xs text-muted-foreground sm:block">Acciones optimizadas para el teléfono</span></div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <ActionLink href="/caja-chile" icon={FiDollarSign} label="Caja Chile" detail="Registrar o revisar flujo CLP" tone="positive" />
          <ActionLink href="/cuadre-caja" icon={FiLink} label="Cuadre de Caja" detail="Ver dinero prestable real" tone="neutral" />
          <ActionLink href="/busetas" icon={FiTruck} label="Busetas" detail="Resultado y reportes COP" tone="warning" />
          <ActionLink href="/portafolio" icon={FiBriefcase} label="Portafolio" detail="Posiciones y costo promedio" tone="neutral" />
        </div>
      </section>

      <section className="space-y-3" aria-labelledby="attention-title">
        <div className="flex items-end justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">Centro de atención</p><h2 id="attention-title" className="mt-1 text-xl font-bold tracking-tight">Lo que merece tu atención</h2></div>{attention.length === 0 && <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300"><FiCheckCircle aria-hidden="true" /> Todo al día</span>}</div>
        {attention.length > 0 ? <div className="grid gap-3 md:grid-cols-2">{attention.map((item) => <AttentionItem key={item.title} {...item} />)}</div> : <div className="rounded-2xl border border-dashed bg-muted/20 p-5 text-sm text-muted-foreground">No hay alertas críticas en este momento. Mantén actualizados los recaudos y movimientos del día.</div>}
      </section>

      <section className="space-y-3" aria-labelledby="modules-title">
        <div><p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">Panorama por módulo</p><h2 id="modules-title" className="mt-1 text-xl font-bold tracking-tight">Cada frente, con su propia moneda y propósito</h2></div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <ModuleCard href="/caja-chile" icon={FiDollarSign} title="Caja Chile" eyebrow="Flujo mensual · CLP" value={formatCLP(chileMonthBalance)} detail={`Ingresos ${formatCLP(chileMonthIncome)} · gastos ${formatCLP(chileMonthExpense)}`} tone={chileMonthBalance >= 0 ? "positive" : "negative"} footer={monthLabel(chileNow.monthKey, "es-CL")} />
          <ModuleCard href="/cuadre-caja" icon={FiLink} title="Cuadre de Caja" eyebrow="Disponible neto · CLP" value={formatCLP(treasury.netLendable)} detail={`Bruto ${formatCLP(treasury.immediatelyLendable)} · sueldos ${formatCLP(treasury.unpaidPayroll)}`} tone={treasury.netLendable >= 0 ? "positive" : "negative"} footer={`Contra sistema ${formatCLP(treasury.differenceAgainstSystem)}`} />
          <ModuleCard href="/caja-colombia" icon={FiGlobe} title="Caja Colombia" eyebrow="Liquidez real · COP" value={formatCOP(colombia.availableBalance ?? 0)} detail={`Flujo ${formatCOP(colombiaMonthBalance)} en ${monthLabel(colombiaNow.monthKey, "es-CO")}`} tone="neutral" footer="Banco + efectivo" />
          <ModuleCard href="/busetas" icon={FiTruck} title="Busetas" eyebrow="Resultado mensual · COP" value={formatCOP(busetaMonthNet)} detail={`${formatNumber(busetaMonthEntries.length)} reportes confirmados · ${formatNumber(busetas.pendingCount)} pendientes`} tone={busetaMonthNet >= 0 ? "positive" : "negative"} footer="Operación desde 01 ago 2026" />
          <ModuleCard href="/portafolio" icon={FiBriefcase} title="Portafolio" eyebrow="Capital abierto · USD" value={formatUSD(portfolio.summary.capitalInPositions)} detail={`Resultado realizado ${formatUSD(portfolio.summary.realizedGain)} · ${portfolio.positions.length} posiciones`} tone={portfolio.summary.realizedGain >= 0 ? "positive" : "negative"} footer="Costo de posiciones abiertas" />
          <ModuleCard href="/inmueble" icon={FiHome} title="Inmueble Fortezza" eyebrow="Cuota inicial · COP" value={`${(inmueble?.progressInitial ?? 0).toFixed(1)}%`} detail={inmueble ? `${formatCOP(inmueble.totalPaid)} pagados · faltan ${formatCOP(inmueble.remainingInitial)}` : "Sin proyecto configurado"} tone={inmueble?.overdueAmount ? "negative" : "neutral"} footer={inmueble?.nextInstallment ? `Próxima cuota ${formatCOP(inmueble.nextInstallment.remainingAmount)}` : "Abrir seguimiento"} />
        </div>
      </section>

      <div className="grid gap-4 xl:grid-cols-[1.15fr_.85fr]">
        <Card className="border-border/70 bg-card/80 shadow-sm">
          <CardHeader className="border-b border-border/60 pb-4"><CardTitle className="flex items-center gap-2 text-base"><FiCalendar aria-hidden="true" className="text-sky-500" size={17} /> Últimos movimientos de Caja Chile</CardTitle></CardHeader>
          <CardContent className="pt-1">
            {recentMovements.length === 0 ? <p className="py-5 text-sm text-muted-foreground">Aún no hay movimientos registrados.</p> : <ul>{recentMovements.map((transaction, index) => <RecentMovement key={`${transaction.rowIndex ?? transaction.fecha}-${index}`} fecha={dateLabel(transaction.fecha)} category={transaction.categoria} description={transaction.descripcion} amount={transaction.ingreso > 0 ? formatCLP(transaction.ingreso) : formatCLP(transaction.gasto)} isIncome={transaction.ingreso > 0} />)}</ul>}
            <Link href="/caja-chile" className="mt-3 inline-flex min-h-10 items-center gap-1 text-sm font-medium text-primary hover:underline">Ver Caja Chile completa <FiChevronRight aria-hidden="true" size={15} /></Link>
          </CardContent>
        </Card>

        <Card className="border-border/70 bg-card/80 shadow-sm">
          <CardHeader className="border-b border-border/60 pb-4"><CardTitle className="flex items-center gap-2 text-base"><FiUsers aria-hidden="true" className="text-amber-500" size={17} /> Obligaciones y seguimiento</CardTitle></CardHeader>
          <CardContent className="space-y-4 pt-5">
            <div className="flex items-start justify-between gap-3"><div><p className="text-xs text-muted-foreground">Préstamos por cobrar</p><p className="mt-1 font-mono text-xl font-bold">{formatCOP(loans.totalPorCobrar)}</p><p className="mt-1 text-xs text-muted-foreground">{activeLoans.length} persona{activeLoans.length === 1 ? "" : "s"} con saldo activo</p></div><FiUsers aria-hidden="true" className="text-amber-500" size={18} /></div>
            <div className="border-t pt-4"><p className="text-xs text-muted-foreground">Mayor saldo pendiente</p>{topLoan ? <div className="mt-2 flex items-center justify-between gap-3"><span className="font-medium">{topLoan.persona}</span><span className="font-mono text-sm font-semibold text-amber-700 dark:text-amber-300">{formatCOP(topLoan.saldoPendiente)}</span></div> : <p className="mt-2 text-sm text-muted-foreground">No hay obligaciones activas.</p>}</div>
            <Link href="/prestamos" className="inline-flex min-h-10 items-center gap-1 text-sm font-medium text-primary hover:underline">Ver préstamos <FiChevronRight aria-hidden="true" size={15} /></Link>
          </CardContent>
        </Card>
      </div>

      {chile.summary.length > 0 && <section className="space-y-3" aria-labelledby="trend-title"><div><p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">Tendencia</p><h2 id="trend-title" className="mt-1 text-xl font-bold tracking-tight">Evolución de Caja Chile</h2><p className="mt-1 text-sm text-muted-foreground">La gráfica muestra flujo mensual CLP; no representa el dinero físico disponible para prestar.</p></div><DashboardCharts summary={chile.summary} /></section>}

      <section className="flex flex-col gap-3 rounded-2xl border border-dashed bg-muted/15 p-4 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between"><span className="inline-flex items-center gap-2"><FiClock aria-hidden="true" /> Corte consultado {todayLabel}</span><span>CLP, COP y USD se mantienen separados para tomar decisiones correctas.</span></section>
    </div>
  );
}
