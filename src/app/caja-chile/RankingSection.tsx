"use client";

import { useState, useMemo } from "react";
import { FiArrowDownRight, FiArrowUpRight, FiMinus } from "react-icons/fi";
import type { Transaction } from "@/lib/sheets";
import { formatCLP, formatCOP } from "@/lib/format";
import TopRanking from "@/components/TopRanking";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

function parseMonthKey(fecha: string): string {
  const currentYear = new Date().getFullYear();
  const sep = fecha.includes("/") ? "/" : "-";
  const parts = fecha.split(sep);
  let mm: string, yyyy: string;
  if (parts.length === 2) {
    // DD/MM — no year
    [, mm] = parts;
    yyyy = String(currentYear);
  } else if (parts.length === 3) {
    if (parts[0].length === 4) {
      [yyyy, mm] = parts;
    } else {
      [, mm, yyyy] = parts;
    }
  } else {
    return "";
  }
  if (!mm || !yyyy) return "";
  return `${yyyy}-${mm.padStart(2, "0")}`;
}

function monthLabel(key: string): string {
  // "2026-04" → "Abril 2026"
  const [yyyy, mm] = key.split("-");
  const date = new Date(Number(yyyy), Number(mm) - 1, 1);
  return date.toLocaleDateString("es-CL", { month: "long", year: "numeric" });
}

function buildRanking(
  transactions: Transaction[],
  type: "gasto" | "ingreso",
  format: (v: number) => string
) {
  const map = new Map<string, number>();
  for (const t of transactions) {
    const value = type === "gasto" ? t.gasto : t.ingreso;
    if (value <= 0) continue;
    const key = t.categoria.trim() || "Sin categoría";
    map.set(key, (map.get(key) ?? 0) + value);
  }
  return Array.from(map.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([label, value]) => ({ label, value, formatted: format(value) }));
}

function previousMonth(key: string): string {
  const [year, month] = key.split("-").map(Number);
  const date = new Date(year, month - 2, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function CategoryComparison({ transactions, selectedMonth, format }: { transactions: Transaction[]; selectedMonth: string; format: (value: number) => string }) {
  const comparison = useMemo(() => {
    const previous = previousMonth(selectedMonth);
    const currentMap = new Map<string, number>();
    const previousMap = new Map<string, number>();
    for (const transaction of transactions) {
      if (transaction.gasto <= 0) continue;
      const key = transaction.categoria.trim() || "Sin categoría";
      const month = parseMonthKey(transaction.fecha);
      if (month === selectedMonth) currentMap.set(key, (currentMap.get(key) ?? 0) + transaction.gasto);
      if (month === previous) previousMap.set(key, (previousMap.get(key) ?? 0) + transaction.gasto);
    }
    const labels = new Set([...currentMap.keys(), ...previousMap.keys()]);
    return Array.from(labels).map((label) => {
      const current = currentMap.get(label) ?? 0;
      const previousValue = previousMap.get(label) ?? 0;
      return { label, current, previous: previousValue, delta: current - previousValue };
    }).filter((item) => item.current > 0 || item.previous > 0).toSorted((left, right) => Math.abs(right.delta) - Math.abs(left.delta)).slice(0, 6);
  }, [selectedMonth, transactions]);
  if (!selectedMonth) return null;
  const previous = previousMonth(selectedMonth);
  return <Card>
    <CardHeader className="pb-3"><CardTitle className="text-base">¿Qué cambió frente al mes anterior?</CardTitle><p className="text-xs text-muted-foreground">Gastos de {monthLabel(selectedMonth)} vs. {monthLabel(previous)}.</p></CardHeader>
    <CardContent>{comparison.length === 0 ? <p className="text-sm text-muted-foreground">Aún no hay suficientes gastos para comparar.</p> : <ul className="divide-y">{comparison.map((item) => { const direction = item.delta > 0 ? "up" : item.delta < 0 ? "down" : "same"; const Icon = direction === "up" ? FiArrowUpRight : direction === "down" ? FiArrowDownRight : FiMinus; return <li key={item.label} className="flex items-center justify-between gap-3 py-3"><div className="min-w-0"><p className="truncate text-sm font-semibold">{item.label}</p><p className="mt-0.5 text-xs text-muted-foreground">{format(item.current)} este mes · {format(item.previous)} anterior</p></div><div className={direction === "up" ? "flex shrink-0 items-center gap-1 font-mono text-sm font-bold text-rose-600 dark:text-rose-400" : direction === "down" ? "flex shrink-0 items-center gap-1 font-mono text-sm font-bold text-emerald-700 dark:text-emerald-400" : "flex shrink-0 items-center gap-1 font-mono text-sm font-bold text-muted-foreground"}><Icon aria-hidden="true" size={15} />{item.delta > 0 ? "+" : ""}{format(item.delta)}</div></li>; })}</ul>}</CardContent>
  </Card>;
}

export default function RankingSection({
  transactions,
  currency = "CLP",
}: {
  transactions: Transaction[];
  currency?: "CLP" | "COP";
}) {
  const format = currency === "COP" ? formatCOP : formatCLP;
  // Build sorted list of unique months
  const months = useMemo(() => {
    const keys = new Set<string>();
    for (const t of transactions) {
      const k = parseMonthKey(t.fecha);
      if (k) keys.add(k);
    }
    return Array.from(keys).sort().reverse(); // newest first
  }, [transactions]);

  const currentMonth = useMemo(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  }, []);

  // Default to current month if it exists, otherwise the most recent
  const defaultMonth = months.includes(currentMonth) ? currentMonth : (months[0] ?? "");
  const [selectedMonth, setSelectedMonth] = useState(defaultMonth);

  const filtered = useMemo(
    () => transactions.filter((t) => parseMonthKey(t.fecha) === selectedMonth),
    [transactions, selectedMonth]
  );

  const topGastos = useMemo(() => buildRanking(filtered, "gasto", format), [filtered, format]);
  const topIngresos = useMemo(() => buildRanking(filtered, "ingreso", format), [filtered, format]);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <h2 className="text-lg font-semibold">Categorías por mes</h2>
        <Select value={selectedMonth} onValueChange={(v) => v && setSelectedMonth(v)}>
          <SelectTrigger className="w-full sm:w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {months.map((m) => (
              <SelectItem key={m} value={m}>
                {monthLabel(m)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Top gastos por categoría</CardTitle>
          </CardHeader>
          <CardContent>
            <TopRanking title="" items={topGastos} color="rose" />
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Top ingresos por categoría</CardTitle>
          </CardHeader>
          <CardContent>
            <TopRanking title="" items={topIngresos} color="emerald" />
          </CardContent>
        </Card>
      </div>
      <CategoryComparison transactions={transactions} selectedMonth={selectedMonth} format={format} />
    </div>
  );
}
