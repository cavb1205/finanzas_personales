import {
  FiActivity,
  FiArrowDownRight,
  FiArrowUpRight,
  FiCalendar,
  FiClock,
  FiDollarSign,
  FiMapPin,
  FiTrendingUp,
  FiTruck,
  FiUsers,
} from "react-icons/fi";
import type { BusetaLedgerEntry } from "@/lib/finance/busetas";
import { formatCOP, formatNumber } from "@/lib/format";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

type MonthlyPoint = { month: string; bruto: number; gastos: number; neto: number };

interface Props {
  entries: BusetaLedgerEntry[];
  monthly: MonthlyPoint[];
  pendingCount: number;
}

function monthKey(fecha: string): string {
  const parts = fecha.includes("/") ? fecha.split("/") : fecha.split("-");
  if (parts.length !== 3) return "";
  if (fecha.includes("/")) return `${parts[2]}-${parts[1].padStart(2, "0")}`;
  return `${parts[0]}-${parts[1].padStart(2, "0")}`;
}

function dayKey(fecha: string): string {
  const parts = fecha.includes("/") ? fecha.split("/") : fecha.split("-");
  if (parts.length !== 3) return "";
  return fecha.includes("/") ? `${parts[2]}-${parts[1]}-${parts[0]}` : fecha.slice(0, 10);
}

function currentMonthKey(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Bogota",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(new Date());
  return `${parts.find((part) => part.type === "year")?.value}-${parts.find((part) => part.type === "month")?.value}`;
}

function monthLabel(key: string): string {
  const [year, month] = key.split("-");
  return new Intl.DateTimeFormat("es-CO", { month: "long", year: "numeric" }).format(new Date(Number(year), Number(month) - 1, 1));
}

function dateLabel(key: string): string {
  const [year, month, day] = key.split("-");
  return new Intl.DateTimeFormat("es-CO", { day: "2-digit", month: "short" }).format(new Date(Number(year), Number(month) - 1, Number(day)));
}

function signedPercent(current: number, previous: number): number | null {
  if (previous === 0) return null;
  return ((current - previous) / Math.abs(previous)) * 100;
}

function moneyTone(value: number): string {
  return value >= 0 ? "text-emerald-300" : "text-rose-300";
}

function statusLabel(status: BusetaLedgerEntry["status"]): string {
  return status === "confirmed" ? "Confirmado" : status === "pending_review" ? "Revisión" : "Rechazado";
}

export default function BusetasOverview({ entries, monthly, pendingCount }: Props) {
  const confirmed = entries.filter((entry) => entry.status === "confirmed");
  const month = currentMonthKey();
  const currentEntries = confirmed.filter((entry) => monthKey(entry.fecha) === month);
  const currentMonthly = monthly.find((point) => point.month === month);
  const previousMonthly = monthly
    .filter((point) => point.month < month)
    .sort((a, b) => b.month.localeCompare(a.month))[0];
  const bruto = currentMonthly?.bruto ?? currentEntries.reduce((sum, entry) => sum + entry.brutoTotal, 0);
  const gastos = currentMonthly?.gastos ?? currentEntries.reduce((sum, entry) => sum + entry.totalGastos, 0);
  const neto = currentMonthly?.neto ?? currentEntries.reduce((sum, entry) => sum + entry.netoTotal, 0);
  const trips = currentEntries.filter((entry) => entry.entryType === "trip");
  const passengers = trips.reduce((sum, entry) => sum + entry.pasajeros, 0);
  const margin = bruto > 0 ? (neto / bruto) * 100 : 0;
  const variation = signedPercent(neto, previousMonthly?.neto ?? 0);
  const latest = entries[0];
  const expenseTotal = currentEntries.reduce((sum, entry) => sum + entry.totalGastos, 0);
  const expenseBreakdown = [
    { label: "ACPM", value: currentEntries.reduce((sum, entry) => sum + entry.acpm, 0), color: "bg-orange-400" },
    { label: "Básico", value: currentEntries.reduce((sum, entry) => sum + entry.basico, 0), color: "bg-amber-300" },
    { label: "Varios", value: currentEntries.reduce((sum, entry) => sum + entry.varios, 0), color: "bg-sky-400" },
    { label: "Llantas", value: currentEntries.reduce((sum, entry) => sum + entry.montajeLlanta, 0), color: "bg-violet-400" },
    { label: "Otros", value: currentEntries.reduce((sum, entry) => sum + entry.otros, 0), color: "bg-slate-400" },
  ].filter((item) => item.value > 0);

  const routeMap = new Map<string, { trips: number; neto: number; bruto: number }>();
  for (const entry of trips) {
    const route = entry.ruta || "Sin ruta";
    const current = routeMap.get(route) ?? { trips: 0, neto: 0, bruto: 0 };
    current.trips += 1;
    current.neto += entry.netoTotal;
    current.bruto += entry.brutoTotal;
    routeMap.set(route, current);
  }
  const routes = Array.from(routeMap.entries()).sort(([, a], [, b]) => b.neto - a.neto).slice(0, 4);

  const dayMap = new Map<string, { neto: number; trips: number }>();
  for (const entry of trips) {
    const day = dayKey(entry.fecha);
    const current = dayMap.get(day) ?? { neto: 0, trips: 0 };
    current.neto += entry.netoTotal;
    current.trips += 1;
    dayMap.set(day, current);
  }
  const days = Array.from(dayMap.entries()).sort(([a], [b]) => b.localeCompare(a)).slice(0, 7).reverse();
  const maxDayNet = Math.max(...days.map(([, value]) => Math.abs(value.neto)), 1);

  return (
    <div className="space-y-5">
      <section className="relative overflow-hidden rounded-[1.75rem] bg-slate-950 px-5 py-6 text-white shadow-xl shadow-slate-950/10 sm:px-8 sm:py-8">
        <div className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-amber-400/15 blur-3xl" />
        <div className="pointer-events-none absolute bottom-0 left-1/3 h-32 w-80 bg-sky-400/10 blur-3xl" />
        <div className="relative space-y-7">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <Badge className="border-white/10 bg-white/10 text-slate-200 hover:bg-white/10">COP · Operación</Badge>
                <span className="text-xs text-slate-400">Corte desde 01 ago 2026</span>
              </div>
              <h2 className="max-w-xl text-2xl font-semibold tracking-tight sm:text-3xl">Control financiero de Busetas</h2>
              <p className="mt-2 max-w-xl text-sm leading-6 text-slate-400">Una lectura rápida de cuánto produjo la operación, cuánto costó y qué rutas están aportando más.</p>
            </div>
            <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/5 px-3 py-2.5 text-xs text-slate-300">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-400/15 text-emerald-300"><FiActivity size={16} /></span>
              <span><strong className="block text-sm text-white">{currentEntries.length > 0 ? "Operación activa" : "Sin actividad"}</strong>{currentEntries.length > 0 ? `${trips.length} viaje${trips.length === 1 ? "" : "s"} confirmado${trips.length === 1 ? "" : "s"}` : "Registra el primer reporte"}</span>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-[1.3fr_.7fr]">
            <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-5 sm:p-6">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-medium uppercase tracking-[0.16em] text-slate-400">{monthLabel(month)}</p>
                  <p className="mt-3 text-sm text-slate-300">{neto >= 0 ? "Resultado neto" : "Pérdida neta"}</p>
                </div>
                <span className={cn("flex h-10 w-10 items-center justify-center rounded-xl", neto >= 0 ? "bg-emerald-400/15 text-emerald-300" : "bg-rose-400/15 text-rose-300")}>
                  {neto >= 0 ? <FiTrendingUp size={19} /> : <FiArrowDownRight size={19} />}
                </span>
              </div>
              <p className={cn("mt-1 text-3xl font-semibold tracking-tight sm:text-4xl", moneyTone(neto))}>{formatCOP(neto)}</p>
              <div className="mt-5 grid grid-cols-2 gap-4 border-t border-white/10 pt-4 sm:grid-cols-3">
                <div><p className="text-xs text-slate-500">Ingreso bruto</p><p className="mt-1 font-mono text-sm text-white">{formatCOP(bruto)}</p></div>
                <div><p className="text-xs text-slate-500">Gastos</p><p className="mt-1 font-mono text-sm text-rose-200">{formatCOP(gastos)}</p></div>
                <div className="col-span-2 sm:col-span-1"><p className="text-xs text-slate-500">Margen operativo</p><p className="mt-1 font-mono text-sm text-amber-200">{margin.toFixed(1)}%</p></div>
              </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-5">
              <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.16em] text-slate-400"><FiClock size={14} /> Último reporte</div>
              {latest ? (
                <div className="mt-5 space-y-4">
                  <div className="flex items-end justify-between gap-3"><div><p className="text-2xl font-semibold text-white">{latest.fecha}</p><p className="mt-1 text-sm text-slate-400">Buseta {latest.buseta || "—"} · Ruta {latest.ruta || "—"}</p></div><span className={cn("rounded-full px-2 py-1 text-[11px]", latest.status === "confirmed" ? "bg-emerald-400/15 text-emerald-200" : "bg-amber-400/15 text-amber-200")}>{statusLabel(latest.status)}</span></div>
                  <div className="flex items-center justify-between border-t border-white/10 pt-3"><span className="text-sm text-slate-400">Neto del registro</span><span className={cn("font-mono text-lg font-semibold", moneyTone(latest.netoTotal))}>{formatCOP(latest.netoTotal)}</span></div>
                </div>
              ) : <p className="mt-5 text-sm text-slate-400">Aún no hay reportes recibidos.</p>}
            </div>
          </div>
        </div>
      </section>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Viajes confirmados", value: formatNumber(trips.length), detail: `${formatNumber(passengers)} pasajeros`, icon: FiTruck, tone: "text-sky-500" },
          { label: "Gasto por viaje", value: formatCOP(trips.length ? gastos / trips.length : 0), detail: "promedio del mes", icon: FiDollarSign, tone: "text-rose-500" },
          { label: "Neto por viaje", value: formatCOP(trips.length ? neto / trips.length : 0), detail: "promedio del mes", icon: FiArrowUpRight, tone: "text-emerald-500" },
          { label: "Pendientes", value: formatNumber(pendingCount), detail: pendingCount ? "requieren revisión" : "todo al día", icon: FiClock, tone: pendingCount ? "text-amber-500" : "text-muted-foreground" },
        ].map(({ label, value, detail, icon: Icon, tone }) => (
          <Card key={label} className="border-border/70 bg-card/80 shadow-sm">
            <CardContent className="flex items-start justify-between gap-3 p-4">
              <div><p className="text-xs text-muted-foreground">{label}</p><p className="mt-2 text-xl font-semibold tracking-tight">{value}</p><p className="mt-1 text-xs text-muted-foreground">{detail}</p></div>
              <Icon className={cn("mt-0.5", tone)} size={18} />
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.1fr_.9fr]">
        <Card className="border-border/70">
          <CardHeader className="border-b border-border/60 pb-4"><CardTitle className="flex items-center gap-2"><FiMapPin className="text-sky-500" size={17} /> Rendimiento por ruta</CardTitle><CardDescription>Ordenadas por resultado neto confirmado en {monthLabel(month)}.</CardDescription></CardHeader>
          <CardContent className="space-y-4 pt-5">
            {routes.length === 0 ? <p className="text-sm text-muted-foreground">Todavía no hay rutas con viajes confirmados.</p> : routes.map(([route, value], index) => {
              const routeMargin = value.bruto > 0 ? (value.neto / value.bruto) * 100 : 0;
              return <div key={route} className="space-y-2"><div className="flex items-center justify-between gap-3"><div className="flex min-w-0 items-center gap-3"><span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-muted font-mono text-xs text-muted-foreground">0{index + 1}</span><div className="min-w-0"><p className="truncate text-sm font-medium">Ruta {route}</p><p className="text-xs text-muted-foreground">{value.trips} viaje{value.trips === 1 ? "" : "s"} · margen {routeMargin.toFixed(1)}%</p></div></div><p className={cn("shrink-0 font-mono text-sm font-semibold", moneyTone(value.neto))}>{formatCOP(value.neto)}</p></div><div className="h-1.5 overflow-hidden rounded-full bg-muted"><div className={cn("h-full rounded-full", value.neto >= 0 ? "bg-emerald-400" : "bg-rose-400")} style={{ width: `${Math.min(100, Math.max(6, Math.abs(value.neto) / Math.max(Math.abs(routes[0][1].neto), 1) * 100))}%` }} /></div></div>;
            })}
          </CardContent>
        </Card>

        <Card className="border-border/70">
          <CardHeader className="border-b border-border/60 pb-4"><CardTitle className="flex items-center gap-2"><FiCalendar className="text-amber-500" size={17} /> Actividad reciente</CardTitle><CardDescription>Resultado neto por día con reporte confirmado.</CardDescription></CardHeader>
          <CardContent className="space-y-4 pt-5">
            {days.length === 0 ? <p className="text-sm text-muted-foreground">Sin actividad confirmada este mes.</p> : days.map(([day, value]) => <div key={day} className="flex items-center gap-3"><span className="w-14 shrink-0 text-xs text-muted-foreground">{dateLabel(day)}</span><div className="h-2 flex-1 overflow-hidden rounded-full bg-muted"><div className={cn("h-full rounded-full", value.neto >= 0 ? "bg-sky-400" : "bg-rose-400")} style={{ width: `${Math.max(6, Math.abs(value.neto) / maxDayNet * 100)}%` }} /></div><span className={cn("w-24 shrink-0 text-right font-mono text-xs font-medium", moneyTone(value.neto))}>{formatCOP(value.neto)}</span></div>)}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-[.8fr_1.2fr]">
        <Card className="border-border/70">
          <CardHeader className="border-b border-border/60 pb-4"><CardTitle className="flex items-center gap-2"><FiDollarSign className="text-rose-500" size={17} /> En qué se va el gasto</CardTitle><CardDescription>Distribución del gasto confirmado del mes.</CardDescription></CardHeader>
          <CardContent className="space-y-4 pt-5">
            {expenseBreakdown.length === 0 ? <p className="text-sm text-muted-foreground">Sin gastos registrados.</p> : expenseBreakdown.map((item) => <div key={item.label} className="space-y-1.5"><div className="flex items-center justify-between text-xs"><span className="text-muted-foreground">{item.label}</span><span className="font-mono font-medium">{formatCOP(item.value)}</span></div><div className="h-2 overflow-hidden rounded-full bg-muted"><div className={cn("h-full rounded-full", item.color)} style={{ width: `${expenseTotal > 0 ? item.value / expenseTotal * 100 : 0}%` }} /></div></div>)}
          </CardContent>
        </Card>

        <Card className="border-border/70">
          <CardHeader className="border-b border-border/60 pb-4"><CardTitle className="flex items-center gap-2"><FiUsers className="text-violet-500" size={17} /> Lectura operativa</CardTitle><CardDescription>Indicadores que ayudan a decidir dónde enfocar la revisión.</CardDescription></CardHeader>
          <CardContent className="grid gap-4 pt-5 sm:grid-cols-3">
            <div className="rounded-xl bg-muted/45 p-4"><p className="text-xs text-muted-foreground">Pasajeros por viaje</p><p className="mt-2 text-xl font-semibold">{formatNumber(trips.length ? Math.round(passengers / trips.length) : 0)}</p><p className="mt-1 text-xs text-muted-foreground">promedio confirmado</p></div>
            <div className="rounded-xl bg-muted/45 p-4"><p className="text-xs text-muted-foreground">Bruto por pasajero</p><p className="mt-2 text-xl font-semibold">{formatCOP(passengers ? bruto / passengers : 0)}</p><p className="mt-1 text-xs text-muted-foreground">tarifa promedio</p></div>
            <div className="rounded-xl bg-muted/45 p-4"><p className="text-xs text-muted-foreground">Comparación mensual</p><p className={cn("mt-2 flex items-center gap-1 text-xl font-semibold", variation === null || variation >= 0 ? "text-emerald-500" : "text-rose-500")}>{variation === null ? "—" : `${variation >= 0 ? "+" : ""}${variation.toFixed(1)}%`} {variation !== null && (variation >= 0 ? <FiArrowUpRight size={17} /> : <FiArrowDownRight size={17} />)}</p><p className="mt-1 text-xs text-muted-foreground">vs. mes anterior</p></div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
