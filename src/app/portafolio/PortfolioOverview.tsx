"use client";

import { FiActivity, FiArrowDownRight, FiArrowUpRight, FiBriefcase, FiDollarSign, FiRefreshCw, FiTrendingUp } from "react-icons/fi";
import { formatUSD } from "@/lib/format";
import type { PortfolioPosition, PortfolioSnapshot } from "@/lib/finance/portfolio";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

type Props = {
  snapshot: PortfolioSnapshot;
  valuation: { marketValue: number; quotedPositions: number; unquotedCostBasis: number };
  openResult: number;
  openResultPercent: number | null;
  isProfit: boolean;
  biggestPosition: { symbol: string; value: number } | null;
  loadingPrices: boolean;
  quoteTime: string;
  onRefresh: () => void;
  onCreate: () => void;
};

function positionAverage(position: PortfolioPosition): string {
  return position.averagePurchasePrice === null ? "—" : formatUSD(position.averagePurchasePrice);
}

function signedMoney(value: number): string {
  if (value === 0) return formatUSD(0);
  return `${value > 0 ? "+" : "−"}${formatUSD(Math.abs(value))}`;
}

export default function PortfolioOverview({
  snapshot,
  valuation,
  openResult,
  openResultPercent,
  isProfit,
  biggestPosition,
  loadingPrices,
  quoteTime,
  onRefresh,
  onCreate,
}: Props) {
  const marketLabel = snapshot.positions.length > 0 && valuation.quotedPositions === snapshot.positions.length ? "Valor de mercado" : "Valor cotizado";
  const resultLabel = openResult === 0 ? "Resultado no realizado" : isProfit ? "Ganancias no realizadas" : "Pérdidas no realizadas";
  const coverage = snapshot.positions.length > 0 ? (valuation.quotedPositions / snapshot.positions.length) * 100 : 0;
  const largestWeight = biggestPosition && valuation.marketValue > 0 ? (biggestPosition.value / valuation.marketValue) * 100 : null;
  const averageCosts = snapshot.positions.filter((position) => position.averagePurchasePrice !== null).slice(0, 3);

  return (
    <div className="space-y-4">
      <section className="relative overflow-hidden rounded-[1.75rem] bg-slate-950 px-5 py-6 text-white shadow-xl shadow-slate-950/10 sm:px-8 sm:py-8">
        <div className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-emerald-400/15 blur-3xl" />
        <div className="pointer-events-none absolute bottom-0 left-1/3 h-32 w-80 bg-sky-400/10 blur-3xl" />
        <div className="relative space-y-7">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <div className="mb-3 flex flex-wrap items-center gap-2"><Badge className="border-white/10 bg-white/10 text-slate-200 hover:bg-white/10">USD · Inversiones</Badge><span className="text-xs text-slate-400">Fuente: PostgreSQL</span></div>
              <h2 className="max-w-xl text-2xl font-semibold tracking-tight sm:text-3xl">Control de portafolio</h2>
              <p className="mt-2 max-w-xl text-sm leading-6 text-slate-400">Una lectura rápida del valor actual, el costo promedio de tus posiciones y el rendimiento que todavía no has realizado.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" className="min-h-11 border-white/15 bg-white/5 text-white hover:bg-white/10 hover:text-white" onClick={onRefresh} disabled={loadingPrices} aria-label="Actualizar cotizaciones"><FiRefreshCw className={loadingPrices ? "animate-spin" : ""} /></Button>
              <Button type="button" className="min-h-11 bg-emerald-400 text-slate-950 hover:bg-emerald-300" onClick={onCreate}><FiDollarSign className="mr-2" />Registrar operación</Button>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-[1.3fr_.7fr]">
            <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-5 sm:p-6">
              <div className="flex items-start justify-between gap-4"><div><p className="text-xs font-medium uppercase tracking-[0.16em] text-slate-400">{marketLabel}</p><p className="mt-3 text-sm text-slate-300">Valor de las posiciones abiertas</p></div><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-400/15 text-emerald-300"><FiBriefcase size={19} /></span></div>
              <p className="mt-1 text-3xl font-semibold tracking-tight text-emerald-300 sm:text-4xl">{valuation.quotedPositions ? formatUSD(valuation.marketValue) : "Sin cotización"}</p>
                <div className="mt-5 grid grid-cols-2 gap-4 border-t border-white/10 pt-4 sm:grid-cols-3"><div><p className="text-xs text-slate-500">Costo invertido</p><p className="mt-1 font-mono text-sm text-white">{formatUSD(snapshot.summary.capitalInPositions)}</p></div><div><p className="text-xs text-slate-500">Resultado abierto</p><p className={cn("mt-1 font-mono text-sm", isProfit ? "text-emerald-200" : "text-rose-200")}>{openResultPercent === null ? "—" : signedMoney(openResult)}</p></div><div className="col-span-2 sm:col-span-1"><p className="text-xs text-slate-500">Cobertura de precios</p><p className="mt-1 font-mono text-sm text-amber-200">{valuation.quotedPositions}/{snapshot.positions.length} · {coverage.toFixed(0)}%</p></div></div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-5"><div className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.16em] text-slate-400"><FiActivity size={14} /> Cotizaciones</div><div className="mt-5 space-y-4"><div><p className="text-2xl font-semibold text-white">{quoteTime}</p><p className="mt-1 text-sm text-slate-400">{loadingPrices ? "Actualizando precios…" : "Última actualización"}</p></div><div className="border-t border-white/10 pt-3"><p className="text-sm text-slate-400">{valuation.unquotedCostBasis > 0 ? `${formatUSD(valuation.unquotedCostBasis)} sin cotización` : "Todas las posiciones tienen precio"}</p><div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-emerald-400" style={{ width: `${coverage}%` }} /></div></div></div></div>
          </div>
        </div>
      </section>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Capital en posiciones", value: formatUSD(snapshot.summary.capitalInPositions), detail: "costo de unidades abiertas", icon: FiDollarSign, tone: "text-sky-500" },
          { label: resultLabel, value: openResultPercent === null ? "—" : `${isProfit && openResult > 0 ? "+" : ""}${formatUSD(Math.abs(openResult))}`, detail: openResultPercent === null ? "faltan cotizaciones" : `${Math.abs(openResultPercent).toFixed(2)}% sobre el costo`, icon: isProfit ? FiArrowUpRight : FiArrowDownRight, tone: isProfit ? "text-emerald-500" : "text-rose-500" },
          { label: "Resultado realizado", value: `${snapshot.summary.realizedGain >= 0 ? "+" : "−"}${formatUSD(Math.abs(snapshot.summary.realizedGain))}`, detail: `Dividendos netos ${formatUSD(snapshot.summary.dividends)}`, icon: FiTrendingUp, tone: snapshot.summary.realizedGain >= 0 ? "text-emerald-500" : "text-rose-500" },
          { label: "Mayor exposición", value: biggestPosition?.symbol ?? "—", detail: largestWeight === null ? "sin precio disponible" : `${largestWeight.toFixed(1)}% del valor cotizado`, icon: FiBriefcase, tone: "text-violet-500" },
        ].map(({ label, value, detail, icon: Icon, tone }) => <Card key={label} className="border-border/70 bg-card/80 shadow-sm"><CardContent className="flex items-start justify-between gap-3 p-4"><div><p className="text-xs text-muted-foreground">{label}</p><p className="mt-2 text-xl font-semibold tracking-tight">{value}</p><p className="mt-1 text-xs text-muted-foreground">{detail}</p></div><Icon className={tone} size={18} /></CardContent></Card>)}
      </div>

      {averageCosts.length > 0 && <Card className="border-border/70"><CardContent className="p-4"><div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div><p className="text-sm font-semibold">Promedio de compra</p><p className="mt-1 text-xs text-muted-foreground">Costo promedio por unidad, incluyendo comisiones de compra.</p></div><div className="grid grid-cols-1 gap-2 sm:grid-cols-3">{averageCosts.map((position) => <div key={position.assetId} className="rounded-xl bg-muted/45 px-3 py-2"><p className="text-xs font-medium">{position.symbol}</p><p className="mt-0.5 font-mono text-sm">{positionAverage(position)}</p></div>)}</div></div></CardContent></Card>}
    </div>
  );
}
