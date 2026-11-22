"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { FiCalendar, FiCheck, FiClock, FiExternalLink, FiTrendingDown, FiTrendingUp } from "react-icons/fi";
import Link from "next/link";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { formatCLP } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { CajaChileRecurringOccurrence } from "@/lib/finance/caja-chile-recurring";

function todayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function dayLabel(value: string): string {
  const today = todayIso();
  if (value === today) return "Hoy";
  const tomorrow = new Date(`${today}T12:00:00`); tomorrow.setDate(tomorrow.getDate() + 1);
  if (value === tomorrow.toISOString().slice(0, 10)) return "Mañana";
  return new Intl.DateTimeFormat("es-CL", { weekday: "short", day: "numeric", month: "short" }).format(new Date(`${value}T12:00:00`));
}

function scopeLabel(scope: CajaChileRecurringOccurrence["moneyScope"]): string {
  return scope === "personal" ? "Personal" : scope === "work" ? "Trabajo" : "Compartido";
}

export default function RecurringSchedule({ occurrences, compact = false }: { occurrences: CajaChileRecurringOccurrence[]; compact?: boolean }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState<CajaChileRecurringOccurrence | null>(null);
  const [isPosting, setIsPosting] = useState(false);
  const visible = useMemo(() => compact ? occurrences.filter((item) => item.occurrenceOn <= todayIso()).slice(0, 5) : occurrences, [compact, occurrences]);
  const pending = occurrences.filter((item) => item.status === "pending");
  const due = pending.filter((item) => item.occurrenceOn <= todayIso());

  async function complete() {
    if (!confirming) return;
    setIsPosting(true);
    try {
      const response = await fetch("/api/transactions/caja-chile/recurring/occurrences", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ruleId: confirming.ruleId, occurrenceOn: confirming.occurrenceOn }) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result?.error ?? "No se pudo registrar el movimiento");
      toast.success(`${confirming.movementKind === "income" ? "Ingreso" : "Gasto"} registrado en Caja Chile`);
      setConfirming(null); router.refresh();
    } catch (error) { toast.error(error instanceof Error ? error.message : "No se pudo registrar el movimiento"); }
    finally { setIsPosting(false); }
  }

  if (compact && visible.length === 0) return null;
  return <section aria-labelledby={compact ? "recurring-due-title" : "recurring-calendar-title"} className="rounded-3xl border bg-card p-5 shadow-sm sm:p-6">
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div><div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground"><FiCalendar aria-hidden="true" size={14} />Calendario operativo</div><h2 id={compact ? "recurring-due-title" : "recurring-calendar-title"} className="mt-1 text-lg font-bold">{compact ? "Para registrar hoy" : "Próximos 30 días"}</h2><p className="mt-1 text-sm text-muted-foreground">{due.length > 0 ? `${due.length} movimiento${due.length === 1 ? "" : "s"} listo${due.length === 1 ? "" : "s"} para registrar.` : compact ? "No tienes compromisos vencidos ni para hoy." : "Cada registro se crea solo cuando lo confirmas."}</p></div>
      {compact ? <Link href="/caja-chile/recurrentes" className={buttonVariants({ variant: "outline", size: "sm", className: "min-h-10" })}>Ver calendario<FiExternalLink aria-hidden="true" className="ml-2" size={14} /></Link> : <div className="rounded-2xl bg-muted/45 px-3 py-2 text-right text-xs"><p className="font-mono font-bold">{pending.length}</p><p className="text-muted-foreground">pendientes</p></div>}
    </div>
    {visible.length === 0 ? <div className="mt-5 rounded-2xl border border-dashed p-5 text-sm text-muted-foreground">No hay plantillas activas en este periodo.</div> : <ol className="mt-5 divide-y">{visible.map((item) => { const dueNow = item.occurrenceOn <= todayIso(); const paid = item.status === "paid"; const isIncome = item.movementKind === "income"; return <li key={`${item.ruleId}:${item.occurrenceOn}`} className={cn("flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between", paid && "opacity-65")}><div className="flex min-w-0 items-start gap-3"><span aria-hidden="true" className={cn("mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl", paid ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" : isIncome ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" : dueNow ? "bg-rose-500/10 text-rose-600 dark:text-rose-400" : "bg-muted text-muted-foreground")}>{paid ? <FiCheck size={17} /> : isIncome ? <FiTrendingUp size={17} /> : <FiTrendingDown size={17} />}</span><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><p className="truncate font-semibold">{item.description}</p><Badge variant={paid ? "secondary" : dueNow ? "default" : "outline"}>{paid ? "Registrado" : dueNow ? item.occurrenceOn < todayIso() ? "Pendiente" : "Hoy" : dayLabel(item.occurrenceOn)}</Badge></div><p className="mt-1 flex flex-wrap gap-x-2 text-xs text-muted-foreground"><span>{dayLabel(item.occurrenceOn)}</span><span>· {item.categoryName}</span><span>· {scopeLabel(item.moneyScope)}</span></p></div></div><div className="flex items-center justify-between gap-3 sm:justify-end"><p className={cn("font-mono text-base font-bold", isIncome ? "text-emerald-700 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400")}>{isIncome ? "+" : "−"}{formatCLP(item.amount)}</p>{paid ? <Badge variant="secondary">Registrado</Badge> : dueNow ? <Button size="sm" className="min-h-10" onClick={() => setConfirming(item)}><FiCheck aria-hidden="true" className="mr-2" size={15} />Registrar</Button> : <span className="inline-flex items-center gap-1 text-xs text-muted-foreground"><FiClock aria-hidden="true" size={13} />Aún no vence</span>}</div></li>; })}</ol>}
    <Dialog open={Boolean(confirming)} onOpenChange={(open) => { if (!open && !isPosting) setConfirming(null); }}><DialogContent><DialogHeader><DialogTitle>Registrar movimiento recurrente</DialogTitle><DialogDescription>Se creará un {confirming?.movementKind === "income" ? "ingreso" : "gasto"} real en Caja Chile con fecha {confirming ? dayLabel(confirming.occurrenceOn) : ""}. Esta operación no se puede duplicar.</DialogDescription></DialogHeader><div className="rounded-2xl border bg-muted/30 p-4"><p className="font-semibold">{confirming?.description}</p><p className="mt-1 text-sm text-muted-foreground">{confirming?.categoryName} · {confirming && scopeLabel(confirming.moneyScope)}</p><p className="mt-3 font-mono text-lg font-bold">{confirming && formatCLP(confirming.amount)}</p></div><DialogFooter><Button variant="outline" onClick={() => setConfirming(null)} disabled={isPosting}>Cancelar</Button><Button onClick={complete} disabled={isPosting}>{isPosting ? "Registrando…" : "Confirmar y registrar"}</Button></DialogFooter></DialogContent></Dialog>
  </section>;
}
