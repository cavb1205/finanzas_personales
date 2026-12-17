import Link from "next/link";
import {
  FiActivity,
  FiAlertTriangle,
  FiArrowDownRight,
  FiArrowUpRight,
  FiBriefcase,
  FiCalendar,
  FiChevronRight,
  FiDollarSign,
  FiGlobe,
  FiHome,
  FiLink,
  FiTruck,
  FiUsers,
} from "react-icons/fi";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { formatCLP, formatCOP, formatNumber, formatUSD } from "@/lib/format";
import { cashLedgerRepository } from "@/lib/finance";
import { getTreasuryDashboardSummary } from "@/lib/finance/cash-reconciliation";
import { getCajaChileAlertSettings } from "@/lib/finance/caja-chile-alert-settings";
import { getCajaChileBudgetOverview } from "@/lib/finance/caja-chile-budgets";
import { getCajaChileRecurringOverview, santiagoToday } from "@/lib/finance/caja-chile-recurring";
import { getUsdRates, toUsd } from "@/lib/fx";
import { monthToDate, previousMonth, sumCategory } from "@/lib/finance/home-summary";
import { getBusetaSnapshot } from "@/lib/finance/busetas";
import { getPortfolioSnapshot } from "@/lib/finance/portfolio";
import { loansRepository } from "@/lib/loans/repository";
import { realEstateRepository } from "@/lib/real-estate/repository";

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

type Loaded<T> = { ok: true; value: T } | { ok: false };

/** Un bloque que falla no debe tumbar el inicio completo. */
async function load<T>(name: string, task: () => Promise<T>): Promise<Loaded<T>> {
  try {
    return { ok: true, value: await task() };
  } catch (error) {
    console.error(`[inicio] No se pudo cargar ${name}`, error);
    return { ok: false };
  }
}

function Unavailable({ title }: { title: string }) {
  return (
    <Card className="h-full border-dashed border-border/70 bg-card/60 shadow-sm">
      <CardContent className="flex h-full flex-col justify-center gap-1 p-4 sm:p-5">
        <h3 className="text-base font-semibold">{title}</h3>
        <p className="text-xs leading-5 text-muted-foreground">No se pudo cargar ahora. Recarga la página para reintentar.</p>
      </CardContent>
    </Card>
  );
}

function updatedLabel(iso: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("es-CL", { timeZone: "America/Santiago", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(date);
}

function SectionTitle({ id, children }: { id: string; children: React.ReactNode }) {
  return <h2 id={id} className="text-lg font-bold tracking-tight">{children}</h2>;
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

function ModuleCard({ href, icon: Icon, title, eyebrow, value, detail, tone = "neutral", footer }: { href: string; icon: typeof FiActivity; title: string; eyebrow: string; value: string; detail: string; tone?: Tone; footer?: string }) {
  const classes = toneClasses[tone];
  return (
    <Link href={href} className="group block">
      <Card className={cn("h-full border-border/70 bg-card/80 shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary/35 hover:shadow-md", classes.border)}>
        <CardContent className="flex h-full flex-col p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div><h3 className="text-base font-semibold">{title}</h3><p className="mt-0.5 text-xs font-medium text-muted-foreground">{eyebrow}</p></div>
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
  const [chileR, colombiaR, treasuryR, loansR, portfolioR, inmuebleR, busetasR, alertsR, fxR] = await Promise.all([
    load("Caja Chile", () => cashLedgerRepository.getCashLedger("chile")),
    load("Caja Colombia", () => cashLedgerRepository.getCashLedger("colombia")),
    load("Cuadre de Caja", () => getTreasuryDashboardSummary()),
    load("Préstamos", () => loansRepository.getLedger()),
    load("Portafolio", () => getPortfolioSnapshot()),
    load("Inmueble", () => realEstateRepository.getOverview()),
    load("Busetas", () => getBusetaSnapshot()),
    load("Alertas", async () => {
      const settings = await getCajaChileAlertSettings();
      const [budgets, recurring] = await Promise.all([
        settings.budgetAlertEnabled ? getCajaChileBudgetOverview({ threshold: settings.budgetThresholdPct / 100, enabled: true }) : Promise.resolve(null),
        settings.recurringAlertEnabled ? getCajaChileRecurringOverview() : Promise.resolve(null),
      ]);
      return { settings, budgets, recurring };
    }),
    load("Tasas de cambio", () => getUsdRates()),
  ]);

  const chileNow = dateParts("America/Santiago");
  const colombiaNow = dateParts("America/Bogota");
  const chileYear = Number(chileNow.year);
  const chileMonth = Number(chileNow.month);
  const chileDay = Number(chileNow.day);
  const colombiaYear = Number(colombiaNow.year);
  const colombiaMonth = Number(colombiaNow.month);
  const colombiaDay = Number(colombiaNow.day);
  const chilePrev = previousMonth(chileYear, chileMonth);
  const colombiaPrev = previousMonth(colombiaYear, colombiaMonth);

  const chile = chileR.ok ? chileR.value : null;
  const colombia = colombiaR.ok ? colombiaR.value : null;
  const treasury = treasuryR.ok ? treasuryR.value : null;
  const loans = loansR.ok ? loansR.value : null;
  const portfolio = portfolioR.ok ? portfolioR.value : null;
  const inmueble = inmuebleR.ok ? inmuebleR.value : null;
  const busetas = busetasR.ok ? busetasR.value : null;
  const alerts = alertsR.ok ? alertsR.value : null;
  const fx = fxR.ok ? fxR.value : null;
  const clpUsd = fx && treasury ? toUsd(treasury.netLendable, fx.clp) : null;
  const copUsd = fx && colombia && colombia.availableBalance != null ? toUsd(colombia.availableBalance, fx.cop) : null;
  const investedUsd = portfolio ? portfolio.summary.capitalInPositions : null;
  const totalUsd = clpUsd !== null || copUsd !== null || investedUsd !== null ? (clpUsd ?? 0) + (copUsd ?? 0) + (investedUsd ?? 0) : null;

  const CUOTA = "Cuota de inmueble";
  const chileNowMonth = chile ? monthToDate(chile.transactions, chileYear, chileMonth, chileDay) : null;
  const chilePrevMonth = chile ? monthToDate(chile.transactions, chilePrev.year, chilePrev.month, chileDay) : null;
  const colombiaNowMonth = colombia ? monthToDate(colombia.transactions, colombiaYear, colombiaMonth, colombiaDay, { excludeCategory: CUOTA }) : null;
  const colombiaPrevMonth = colombia ? monthToDate(colombia.transactions, colombiaPrev.year, colombiaPrev.month, colombiaDay, { excludeCategory: CUOTA }) : null;
  const colombiaCuotaPaid = colombia ? sumCategory(colombia.transactions, colombiaYear, colombiaMonth, CUOTA) : 0;

  const busetaMonthEntries = busetas ? busetas.entries.filter((entry) => entry.status === "confirmed" && monthKey(entry.fecha) === colombiaNow.monthKey) : [];
  const busetaMonthNet = busetaMonthEntries.reduce((sum, entry) => sum + entry.netoTotal, 0);
  const receivable = loans ? loans.resumen.filter((person) => person.direction === "receivable" && person.saldoPendiente > 0) : [];
  const payable = loans ? loans.resumen.filter((person) => person.direction === "payable" && person.saldoPendiente > 0) : [];
  const topLoan = receivable.toSorted((left, right) => right.saldoPendiente - left.saldoPendiente)[0];
  const openPositions = portfolio ? portfolio.positions.filter((position) => position.quantity > 0) : [];
  const recentMovements = chile ? chile.transactions.slice(0, 5) : [];

  const todayIso = (() => {
    const today = santiagoToday();
    return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  })();
  const dueRecurring = alerts?.recurring ? alerts.recurring.occurrences.filter((item) => item.status === "pending" && item.occurrenceOn <= todayIso) : [];
  const budgetAlerts = alerts?.budgets?.alerts ?? [];

  const attention: Array<{ href: string; icon: typeof FiActivity; title: string; detail: string; tone: Tone }> = [];
  if (treasury && treasury.duePayroll > 0) attention.push({ href: "/cuadre-caja/sueldos", icon: FiUsers, title: "Sueldos por pagar", detail: `${formatCLP(treasury.duePayroll)} de semanas cuyo sábado de pago ya llegó.`, tone: "warning" });
  if (inmueble?.overdueAmount && inmueble.overdueAmount > 0) attention.push({ href: "/inmueble", icon: FiHome, title: "Cuota de inmueble vencida", detail: `${formatCOP(inmueble.overdueAmount)} requieren seguimiento en Fortezza.`, tone: "negative" });
  if (budgetAlerts.length > 0) attention.push({ href: "/caja-chile", icon: FiAlertTriangle, title: `${budgetAlerts.length} presupuesto${budgetAlerts.length === 1 ? "" : "s"} cerca del límite`, detail: budgetAlerts.slice(0, 3).map((category) => `${category.name} ${Math.round((category.usage ?? 0) * 100)} %`).join(" · "), tone: budgetAlerts.some((category) => (category.usage ?? 0) >= 1) ? "negative" : "warning" });
  if (dueRecurring.length > 0) attention.push({ href: "/caja-chile", icon: FiCalendar, title: `${dueRecurring.length} movimiento${dueRecurring.length === 1 ? "" : "s"} recurrente${dueRecurring.length === 1 ? "" : "s"} por registrar`, detail: dueRecurring.slice(0, 3).map((item) => item.description).join(" · "), tone: "warning" });
  if (busetas && busetas.pendingCount > 0) attention.push({ href: "/busetas", icon: FiTruck, title: "Reportes de Busetas por revisar", detail: `${busetas.pendingCount} reporte${busetas.pendingCount === 1 ? "" : "s"} pendiente${busetas.pendingCount === 1 ? "" : "s"} no entra${busetas.pendingCount === 1 ? "" : "n"} en el resultado.`, tone: "warning" });
  if (chileNowMonth && (alerts?.settings.deficitAlertEnabled ?? true) && chileNowMonth.balance < 0) attention.push({ href: "/caja-chile", icon: FiArrowDownRight, title: "Caja Chile va en déficit", detail: `${formatCLP(Math.abs(chileNowMonth.balance))} más de gastos que ingresos en ${monthLabel(chileNow.monthKey, "es-CL")}.`, tone: "negative" });

  const failedBlocks = [chileR, colombiaR, treasuryR, loansR, portfolioR, inmuebleR, busetasR, alertsR, fxR].filter((block) => !block.ok).length;
  const todayLabel = new Intl.DateTimeFormat("es-CL", { timeZone: "America/Santiago", weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date());
  const treasuryUpdated = treasury ? updatedLabel(treasury.lastUpdatedAt) : null;

  const comparison = (previous: { balance: number } | null, day: number, format: (value: number) => string) =>
    previous ? `Al día ${day} del mes pasado: ${format(previous.balance)}.` : "";

  return (
    <div className="space-y-6 pb-4 sm:space-y-8">
      <header>
        <p className="text-sm text-muted-foreground first-letter:uppercase">{todayLabel}</p>
        <h1 className="mt-0.5 text-2xl font-semibold tracking-tight sm:text-3xl">Inicio</h1>
      </header>

      {failedBlocks > 0 && (
        <p role="status" className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-800 dark:text-amber-200">
          {failedBlocks === 1 ? "Una sección no se pudo cargar" : `${failedBlocks} secciones no se pudieron cargar`}; el resto de las cifras sí está al día. Recarga para reintentar.
        </p>
      )}

      {attention.length > 0 ? (
        <section className="space-y-3" aria-labelledby="attention-title">
          <SectionTitle id="attention-title">Pendientes</SectionTitle>
          <div className="grid gap-3 md:grid-cols-2">{attention.map((item) => <AttentionItem key={item.title} {...item} />)}</div>
        </section>
      ) : (
        <p className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-200">No tienes pendientes por ahora.</p>
      )}

      <section className="space-y-3" aria-labelledby="month-title">
        <SectionTitle id="month-title">Este mes</SectionTitle>
        <div className="grid gap-3 sm:grid-cols-2">
          {chileNowMonth && chilePrevMonth ? (
            <ModuleCard href="/caja-chile" icon={FiDollarSign} title="Caja Chile" eyebrow={`Resultado de ${monthLabel(chileNow.monthKey, "es-CL")} · CLP`} value={formatCLP(chileNowMonth.balance)} detail={`Entró ${formatCLP(chileNowMonth.income)} y salió ${formatCLP(chileNowMonth.expense)}. ${comparison(chilePrevMonth, chileDay, formatCLP)}`} tone={chileNowMonth.balance >= 0 ? "positive" : "negative"} footer="Ver movimientos" />
          ) : <Unavailable title="Caja Chile" />}
          {colombiaNowMonth && colombiaPrevMonth ? (
            <ModuleCard href="/caja-colombia" icon={FiGlobe} title="Caja Colombia" eyebrow={`Resultado de ${monthLabel(colombiaNow.monthKey, "es-CO")} · COP, sin cuota de inmueble`} value={formatCOP(colombiaNowMonth.balance)} detail={`Entró ${formatCOP(colombiaNowMonth.income)} y salió ${formatCOP(colombiaNowMonth.expense)}. ${comparison(colombiaPrevMonth, colombiaDay, formatCOP)}${colombiaCuotaPaid > 0 ? ` Cuota de inmueble pagada: ${formatCOP(colombiaCuotaPaid)}.` : ""}`} tone={colombiaNowMonth.balance >= 0 ? "positive" : "negative"} footer="Ver movimientos" />
          ) : <Unavailable title="Caja Colombia" />}
        </div>
      </section>

      <section className="space-y-3" aria-labelledby="available-title">
        <SectionTitle id="available-title">Disponible hoy</SectionTitle>
        <div className="grid gap-3 sm:grid-cols-2">
          {treasury ? (
            <ModuleCard href="/cuadre-caja" icon={FiLink} title="Cuadre de Caja" eyebrow="Disponible para prestar · CLP" value={formatCLP(treasury.netLendable)} detail={`Efectivo y bancos ${formatCLP(treasury.immediatelyLendable)}, menos sueldos devengados ${formatCLP(treasury.unpaidPayroll)}.`} tone={treasury.netLendable >= 0 ? "positive" : "negative"} footer={treasuryUpdated ? `Saldos actualizados ${treasuryUpdated}` : "Ver cuadre"} />
          ) : <Unavailable title="Cuadre de Caja" />}
          {colombia ? (
            <ModuleCard href="/caja-colombia" icon={FiGlobe} title="Caja Colombia" eyebrow="Disponible hoy · COP" value={colombia.availableBalance === null || colombia.availableBalance === undefined ? "Sin dato" : formatCOP(colombia.availableBalance)} detail={colombia.availableBalance === null || colombia.availableBalance === undefined ? "Esta fuente no entrega el saldo disponible." : "Banco más efectivo."} tone="neutral" footer="Ver movimientos" />
          ) : <Unavailable title="Caja Colombia" />}
        </div>
        {fx ? (
          <Card className="border-border/70 bg-card/80 shadow-sm">
            <CardContent className="space-y-3 p-4 sm:p-5">
              <div className="flex items-start justify-between gap-3">
                <div><h3 className="text-base font-semibold">Resumen en dólares</h3><p className="mt-0.5 text-xs font-medium text-muted-foreground">Referencial · no mezcla las cajas, solo las expresa en USD</p></div>
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-white/10 text-slate-300"><FiDollarSign aria-hidden="true" size={17} /></span>
              </div>
              <p className="font-mono text-2xl font-bold tracking-tight">{totalUsd === null ? "Sin dato" : formatUSD(totalUsd)}</p>
              <dl className="grid gap-2 text-sm sm:grid-cols-3">
                <div><dt className="text-xs text-muted-foreground">Disponible Chile</dt><dd className="font-mono font-medium">{clpUsd === null ? "Sin dato" : formatUSD(clpUsd)}</dd></div>
                <div><dt className="text-xs text-muted-foreground">Disponible Colombia</dt><dd className="font-mono font-medium">{copUsd === null ? "Sin dato" : formatUSD(copUsd)}</dd></div>
                <div><dt className="text-xs text-muted-foreground">Invertido en portafolio</dt><dd className="font-mono font-medium">{investedUsd === null ? "Sin dato" : formatUSD(investedUsd)}</dd></div>
              </dl>
              <p className="border-t pt-3 text-xs text-muted-foreground">1 USD = {formatNumber(Math.round(fx.clp))} CLP = {formatNumber(Math.round(fx.cop))} COP{fx.updatedAt ? ` · tasas del ${updatedLabel(fx.updatedAt)?.split(",")[0] ?? ""}` : ""}. No incluye préstamos ni el inmueble.</p>
            </CardContent>
          </Card>
        ) : fxR.ok ? null : <Unavailable title="Resumen en dólares" />}
      </section>

      <section className="space-y-3" aria-labelledby="commitments-title">
        <SectionTitle id="commitments-title">Cuota y préstamos</SectionTitle>
        <div className="grid gap-3 sm:grid-cols-2">
          {inmuebleR.ok ? (
            inmueble ? (
              <ModuleCard href="/inmueble" icon={FiHome} title="Inmueble Fortezza" eyebrow="Cuota inicial pagada · COP" value={`${inmueble.progressInitial.toFixed(1)}%`} detail={`Pagado ${formatCOP(inmueble.totalPaid)} · falta ${formatCOP(inmueble.remainingInitial)}.${inmueble.upcoming30Amount > 0 ? ` En los próximos 30 días vencen ${formatCOP(inmueble.upcoming30Amount)}.` : ""}`} tone={inmueble.overdueAmount ? "negative" : "neutral"} footer={inmueble.nextInstallment ? `Próxima cuota: ${formatCOP(inmueble.nextInstallment.remainingAmount)} · vence ${dateLabel(inmueble.nextInstallment.dueOn)}` : "Ver plan de pagos"} />
            ) : (
              <ModuleCard href="/inmueble" icon={FiHome} title="Inmueble Fortezza" eyebrow="Cuota inicial · COP" value="Sin datos" detail="No hay un proyecto configurado." footer="Ver plan de pagos" />
            )
          ) : <Unavailable title="Inmueble Fortezza" />}
          {loans ? (
            <Card className="border-border/70 bg-card/80 shadow-sm">
              <CardHeader className="border-b border-border/60 pb-4"><CardTitle className="flex items-center gap-2 text-base"><FiUsers aria-hidden="true" className="text-amber-500" size={17} /> Préstamos</CardTitle></CardHeader>
              <CardContent className="space-y-3 pt-4">
                <div className="grid grid-cols-2 gap-3">
                  <div><p className="text-xs text-muted-foreground">Te deben · COP</p><p className="mt-1 font-mono text-lg font-bold">{formatCOP(loans.totalPorCobrar)}</p><p className="mt-0.5 text-xs text-muted-foreground">{receivable.length} persona{receivable.length === 1 ? "" : "s"}</p></div>
                  <div><p className="text-xs text-muted-foreground">Debes · COP</p><p className="mt-1 font-mono text-lg font-bold">{formatCOP(loans.totalPorPagar)}</p><p className="mt-0.5 text-xs text-muted-foreground">{payable.length} persona{payable.length === 1 ? "" : "s"}</p></div>
                </div>
                {topLoan && <div className="flex items-center justify-between gap-3 border-t pt-3 text-sm"><span className="text-muted-foreground">Mayor saldo: <span className="font-medium text-foreground">{topLoan.persona}</span></span><span className="font-mono font-semibold text-amber-700 dark:text-amber-300">{formatCOP(topLoan.saldoPendiente)}</span></div>}
                <Link href="/prestamos" className="inline-flex min-h-10 items-center gap-1 text-sm font-medium text-primary hover:underline">Ver préstamos <FiChevronRight aria-hidden="true" size={15} /></Link>
              </CardContent>
            </Card>
          ) : <Unavailable title="Préstamos" />}
        </div>
      </section>

      <section className="space-y-3" aria-labelledby="business-title">
        <SectionTitle id="business-title">Negocio e inversiones</SectionTitle>
        <div className="grid gap-3 sm:grid-cols-2">
          {busetas ? (
            <ModuleCard href="/busetas" icon={FiTruck} title="Busetas" eyebrow={`Ganancia neta de ${monthLabel(colombiaNow.monthKey, "es-CO")} · COP`} value={formatCOP(busetaMonthNet)} detail={`${formatNumber(busetaMonthEntries.length)} ${busetaMonthEntries.length === 1 ? "reporte confirmado" : "reportes confirmados"}${busetas.pendingCount > 0 ? ` · ${formatNumber(busetas.pendingCount)} por revisar` : ""}.`} tone={busetaMonthNet >= 0 ? "positive" : "negative"} footer="Ver reportes" />
          ) : <Unavailable title="Busetas" />}
          {portfolio ? (
            <ModuleCard href="/portafolio" icon={FiBriefcase} title="Portafolio" eyebrow="Dinero invertido (precio de compra) · USD" value={formatUSD(portfolio.summary.capitalInPositions)} detail={`${openPositions.length} ${openPositions.length === 1 ? "posición abierta" : "posiciones abiertas"}.`} tone="neutral" footer="Ver valor actual" />
          ) : <Unavailable title="Portafolio" />}
        </div>
      </section>

      {chile && (
        <Card className="border-border/70 bg-card/80 shadow-sm">
          <CardHeader className="border-b border-border/60 pb-4"><CardTitle className="flex items-center gap-2 text-base"><FiCalendar aria-hidden="true" className="text-sky-500" size={17} /> Últimos movimientos de Caja Chile</CardTitle></CardHeader>
          <CardContent className="pt-1">
            {recentMovements.length === 0 ? <p className="py-5 text-sm text-muted-foreground">Aún no hay movimientos registrados.</p> : <ul>{recentMovements.map((transaction, index) => <RecentMovement key={`${transaction.rowIndex ?? transaction.fecha}-${index}`} fecha={dateLabel(transaction.fecha)} category={transaction.categoria} description={transaction.descripcion} amount={transaction.ingreso > 0 ? formatCLP(transaction.ingreso) : formatCLP(transaction.gasto)} isIncome={transaction.ingreso > 0} />)}</ul>}
            <Link href="/caja-chile" className="mt-3 inline-flex min-h-10 items-center gap-1 text-sm font-medium text-primary hover:underline">Ver Caja Chile completa <FiChevronRight aria-hidden="true" size={15} /></Link>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
