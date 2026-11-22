"use client";

import { useMemo, useState } from "react";
import { FiArrowDownCircle, FiArrowUpCircle } from "react-icons/fi";
import type { LoanEntry, LoanPersonSummary } from "@/lib/loans/types";
import { formatCOP } from "@/lib/format";
import { cn } from "@/lib/utils";
import EmptyState from "@/components/EmptyState";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

interface Props {
  movimientos: LoanEntry[];
  resumen: LoanPersonSummary[];
}

function relationLabel(direction: LoanEntry["direction"]): string {
  return direction === "receivable" ? "Me deben" : "Yo debo";
}

export default function PrestamosDetalle({ movimientos, resumen }: Props) {
  const people = useMemo(() => Array.from(new Set(resumen.map((item) => `${item.persona}::${item.direction}`))), [resumen]);
  const [selected, setSelected] = useState(people[0] ?? "");
  const [persona, direction] = selected.split("::") as [string, LoanEntry["direction"]];
  const filtered = useMemo(() => movimientos.filter((entry) => entry.persona === persona && entry.direction === direction), [movimientos, persona, direction]);
  const summary = resumen.find((item) => item.persona === persona && item.direction === direction);

  if (people.length === 0) return <EmptyState title="Sin personas" description="Registra un movimiento para ver su historial." />;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">Seguimiento</p><h2 className="mt-1 text-lg font-semibold">Detalle por persona</h2></div><Select value={selected} onValueChange={(value) => value && setSelected(value)}><SelectTrigger className="w-full sm:w-56"><SelectValue /></SelectTrigger><SelectContent>{people.map((key) => { const [name, itemDirection] = key.split("::"); return <SelectItem key={key} value={key}>{name} · {relationLabel(itemDirection as LoanEntry["direction"])}</SelectItem>; })}</SelectContent></Select></div>

      {summary && <div className="grid gap-3 sm:grid-cols-3"><div className="rounded-2xl border bg-card p-4"><p className="text-xs text-muted-foreground">Préstamos</p><p className="mt-1 font-mono text-xl font-bold">{formatCOP(summary.totalPrestado)}</p></div><div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/[0.04] p-4"><p className="text-xs text-muted-foreground">Abonos</p><p className="mt-1 font-mono text-xl font-bold text-emerald-600 dark:text-emerald-300">{formatCOP(summary.totalAbonado)}</p></div><div className={cn("rounded-2xl border p-4", summary.saldoPendiente > 0 ? "border-amber-500/20 bg-amber-500/[0.05]" : "border-emerald-500/20 bg-emerald-500/[0.04]")}><p className="text-xs text-muted-foreground">Saldo pendiente</p><p className={cn("mt-1 font-mono text-xl font-bold", summary.saldoPendiente > 0 ? "text-amber-600 dark:text-amber-300" : "text-emerald-600 dark:text-emerald-300")}>{formatCOP(summary.saldoPendiente)}</p></div></div>}

      {filtered.length === 0 ? <EmptyState title="Sin movimientos" description="No hay movimientos para esta relación." /> : <Card><CardHeader className="pb-3"><CardTitle className="text-sm">Línea de tiempo</CardTitle></CardHeader><CardContent><div className="relative space-y-0"><div className="absolute bottom-2 left-4 top-2 w-px bg-border" />{filtered.map((entry) => { const isLoan = entry.entryType === "loan"; return <div key={entry.id} className="relative flex gap-4 pb-5 last:pb-0"><div className={cn("relative z-10 flex size-8 shrink-0 items-center justify-center rounded-full border-2", isLoan ? "border-rose-500/50 bg-rose-500/10 text-rose-500" : "border-emerald-500/50 bg-emerald-500/10 text-emerald-500")}>{isLoan ? <FiArrowDownCircle size={14} /> : <FiArrowUpCircle size={14} />}</div><div className="flex min-w-0 flex-1 items-start justify-between gap-3 pt-1"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><Badge variant="outline" className={cn("text-xs", isLoan ? "border-rose-500/30 text-rose-600 dark:text-rose-300" : "border-emerald-500/30 text-emerald-600 dark:text-emerald-300")}>{isLoan ? "Préstamo" : "Abono"}</Badge><span className="text-xs text-muted-foreground">{entry.fecha}</span></div>{entry.observaciones && <p className="mt-1 text-xs text-muted-foreground">{entry.observaciones}</p>}</div><p className={cn("shrink-0 font-mono text-sm font-semibold", isLoan ? "text-rose-600 dark:text-rose-300" : "text-emerald-600 dark:text-emerald-300")}>{isLoan ? "+" : "−"}{formatCOP(entry.monto)}</p></div></div>; })}</div></CardContent></Card>}
    </div>
  );
}
