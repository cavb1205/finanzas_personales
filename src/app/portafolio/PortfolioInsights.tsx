"use client";

import { useMemo } from "react";
import { useTheme } from "next-themes";
import { Bar, Doughnut } from "react-chartjs-2";
import { ArcElement, BarElement, CategoryScale, Chart as ChartJS, Legend, LinearScale, Tooltip } from "chart.js";
import { formatUSD } from "@/lib/format";
import { getChartTheme } from "@/lib/chartTheme";

ChartJS.register(ArcElement, BarElement, CategoryScale, Legend, LinearScale, Tooltip);

type Props = {
  allocation: { symbol: string; value: number }[];
  capitalFlow: { month: string; netAmount: number; accumulated: number }[];
};

const COLORS = ["#0f766e", "#2563eb", "#d97706", "#7c3aed", "#dc2626", "#0891b2"];

export default function PortfolioInsights({ allocation, capitalFlow }: Props) {
  const { resolvedTheme } = useTheme();
  const theme = getChartTheme(resolvedTheme !== "light");
  const allocationTotal = allocation.reduce((total, item) => total + item.value, 0);
  const allocationData = useMemo(() => ({
    labels: allocation.map((item) => item.symbol),
    datasets: [{ data: allocation.map((item) => item.value), backgroundColor: allocation.map((_, index) => COLORS[index % COLORS.length]), borderWidth: 0 }],
  }), [allocation]);
  const flowData = useMemo(() => ({
    labels: capitalFlow.map((item) => new Intl.DateTimeFormat("es-CL", { month: "short", year: "2-digit" }).format(new Date(`${item.month}-01T12:00:00`))),
    datasets: [{ label: "Capital neto aportado", data: capitalFlow.map((item) => item.accumulated), backgroundColor: "rgba(15, 118, 110, 0.72)", borderRadius: 7, maxBarThickness: 34 }],
  }), [capitalFlow]);

  const barOptions = { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { callbacks: { label: (context: { raw: unknown }) => ` ${formatUSD(context.raw as number)}` } } }, scales: { x: { ticks: { color: theme.tickColor, maxRotation: 0 }, grid: { display: false } }, y: { ticks: { color: theme.tickColor, callback: (value: unknown) => formatUSD(value as number) }, grid: { color: theme.gridColor } } } };
  const doughnutOptions = { responsive: true, maintainAspectRatio: false, cutout: "68%", plugins: { legend: { position: "bottom" as const, labels: { color: theme.legendColor, boxWidth: 10, padding: 14 } }, tooltip: { callbacks: { label: (context: { raw: unknown }) => { const value = context.raw as number; return ` ${formatUSD(value)} · ${allocationTotal ? ((value / allocationTotal) * 100).toFixed(1) : "0"}%`; } } } } };

  return <section className="grid gap-4 lg:grid-cols-5">
    <article className="rounded-2xl border border-border/70 bg-card p-4 shadow-sm lg:col-span-3"><div><h2 className="font-semibold">Capital neto aportado</h2><p className="mt-1 text-sm text-muted-foreground">Compras y comisiones menos ventas y dividendos; no representa rendimiento.</p></div>{capitalFlow.length ? <div className="mt-4 h-60"><Bar data={flowData} options={barOptions} /></div> : <div className="mt-4 flex h-60 items-center justify-center rounded-xl border border-dashed text-sm text-muted-foreground">Aún no hay operaciones para graficar.</div>}</article>
    <article className="rounded-2xl border border-border/70 bg-card p-4 shadow-sm lg:col-span-2"><h2 className="font-semibold">Distribución cotizada</h2><p className="mt-1 text-sm text-muted-foreground">Muestra la concentración actual por activo.</p>{allocation.length ? <div className="relative mt-4 h-60"><Doughnut data={allocationData} options={doughnutOptions} /></div> : <div className="mt-4 flex h-60 items-center justify-center rounded-xl border border-dashed text-sm text-muted-foreground">Se necesita una cotización para mostrar la distribución.</div>}</article>
  </section>;
}
