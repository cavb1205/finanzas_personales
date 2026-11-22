"use client";

import { useMemo, useState } from "react";
import { toast } from "sonner";
import { FiCheckCircle, FiEdit2, FiFileText, FiPlus, FiTrash2, FiAlertTriangle } from "react-icons/fi";
import { formatCOP } from "@/lib/format";
import type { RealEstateInstallment, RealEstateOverview, RealEstatePayment } from "@/lib/real-estate/types";
import { realEstatePaymentFingerprint } from "@/lib/real-estate/fingerprint";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import InmueblePaymentDialog from "./InmueblePaymentDialog";
import { cn } from "@/lib/utils";

const COP = (value: number) => formatCOP(value).replace(/,00$/, "");
const paymentMethodLabel: Record<RealEstatePayment["paymentMethod"], string> = { pse: "PSE", transfer: "Transferencia", cash: "Efectivo", other: "Otro" };
const statusLabel: Record<RealEstateInstallment["status"], string> = { pending: "Pendiente", partial: "Abono parcial", paid: "Pagada", overdue: "Vencida", cancelled: "Cancelada" };

function dateLabel(value: string | null) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("es-CO", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(`${value}T12:00:00`));
}

function Metric({ label, value, hint, tone = "default" }: { label: string; value: string; hint?: string; tone?: "default" | "positive" | "warning" }) {
  return <div className="rounded-2xl border bg-card/90 p-4 shadow-sm"><p className="text-xs font-medium uppercase tracking-[0.12em] text-muted-foreground">{label}</p><p className={cn("mt-2 text-xl font-semibold tracking-tight", tone === "positive" && "text-emerald-500", tone === "warning" && "text-amber-500")}>{value}</p>{hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}</div>;
}

export default function InmuebleWorkspace({ overview }: { overview: RealEstateOverview | null }) {
  const [creating, setCreating] = useState(false);
  const [newInstallmentId, setNewInstallmentId] = useState<number | null>(null);
  const [editing, setEditing] = useState<RealEstatePayment | null>(null);
  const [deleting, setDeleting] = useState<RealEstatePayment | null>(null);
  const [deletingNow, setDeletingNow] = useState(false);

  const pending = useMemo(() => overview?.installments.filter((item) => item.status !== "paid" && item.status !== "cancelled") ?? [], [overview]);
  if (!overview) return <div className="rounded-2xl border border-dashed p-8 text-sm text-muted-foreground">No hay un inmueble configurado todavía.</div>;
  const currentOverview = overview;
  const { project } = currentOverview;
  function openCreate(installment?: RealEstateInstallment) {
    setNewInstallmentId(installment?.id ?? currentOverview.nextInstallment?.id ?? null);
    setCreating(true);
  }

  async function deletePayment() {
    if (!deleting) return;
    setDeletingNow(true);
    try {
      const response = await fetch("/api/inmueble", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: deleting.id, fingerprint: realEstatePaymentFingerprint(deleting) }) });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) { toast.error(body?.error ?? "No se pudo eliminar el pago"); return; }
      toast.success("Pago eliminado y saldo de Caja Colombia restaurado"); setDeleting(null); window.location.reload();
    } finally { setDeletingNow(false); }
  }

  return <div className="space-y-6">
    <section className="relative overflow-hidden rounded-3xl border bg-gradient-to-br from-slate-950 via-violet-950 to-slate-900 p-6 text-white shadow-xl sm:p-8">
      <div className="absolute -right-16 -top-20 h-56 w-56 rounded-full bg-violet-500/20 blur-3xl" />
      <div className="relative flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <div><p className="text-xs font-semibold uppercase tracking-[0.18em] text-violet-200">Inversión inmobiliaria · Colombia</p><h2 className="mt-2 text-3xl font-semibold tracking-tight">{project.name}</h2><p className="mt-2 text-sm text-slate-300">{project.tower} · Unidad {project.unit} · {project.city}</p><div className="mt-5 flex flex-wrap gap-2 text-xs"><span className="rounded-full bg-white/10 px-3 py-1.5">Plan vigente · 33 cuotas</span><span className="rounded-full bg-white/10 px-3 py-1.5">Separación {COP(project.separationAmount)}</span><span className="rounded-full bg-white/10 px-3 py-1.5">Estado: Reservado</span></div></div>
        <Button onClick={() => openCreate()} className="min-h-11 bg-white text-slate-950 hover:bg-slate-100"><FiPlus /> Registrar pago</Button>
      </div>
      <div className="relative mt-8 grid gap-4 sm:grid-cols-3"><div><p className="text-xs text-slate-400">Valor estimado</p><p className="mt-1 text-xl font-semibold">{COP(project.estimatedTotalPrice)}</p></div><div><p className="text-xs text-slate-400">Cuota inicial objetivo</p><p className="mt-1 text-xl font-semibold">{COP(project.initialTarget)}</p></div><div><p className="text-xs text-slate-400">Crédito estimado</p><p className="mt-1 text-xl font-semibold">{COP(project.mortgageEstimate)}</p></div></div>
    </section>

    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Metric label="Pagado cuota inicial" value={COP(overview.totalPaid)} hint={`${overview.progressInitial.toFixed(1)}% del objetivo`} tone="positive" /><Metric label="Pendiente cuota inicial" value={COP(overview.remainingInitial)} hint="Separación + cuotas" /><Metric label="Próxima cuota" value={overview.nextInstallment ? COP(overview.nextInstallment.remainingAmount) : "Sin pendientes"} hint={overview.nextInstallment ? `${overview.nextInstallment.label} · vence ${dateLabel(overview.nextInstallment.dueOn)}` : undefined} tone={overview.nextInstallment?.status === "overdue" ? "warning" : "default"} /><Metric label="Próximos 30 días" value={COP(overview.upcoming30Amount)} hint={overview.overdueAmount > 0 ? `${COP(overview.overdueAmount)} vencido` : "Sin vencidos"} tone={overview.overdueAmount > 0 ? "warning" : "default"} /></div>

    <section className="rounded-2xl border bg-card p-5 shadow-sm sm:p-6"><div className="flex items-center justify-between gap-3"><div><h2 className="font-semibold">Avance de la cuota inicial</h2><p className="text-sm text-muted-foreground">Solo los pagos registrados cuentan para el avance.</p></div><span className="text-lg font-semibold text-violet-500">{overview.progressInitial.toFixed(1)}%</span></div><div className="mt-4 h-3 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-500 transition-all" style={{ width: `${overview.progressInitial}%` }} /></div><div className="mt-3 flex justify-between text-xs text-muted-foreground"><span>{COP(overview.totalPaid)} pagado</span><span>{COP(overview.totalScheduledInitial)} objetivo</span></div></section>

    {overview.overdueAmount > 0 && <div role="alert" className="flex items-start gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm"><FiAlertTriangle className="mt-0.5 shrink-0 text-amber-500" /><div><p className="font-semibold">Hay cuotas vencidas</p><p className="mt-1 text-muted-foreground">Revisa el calendario y registra los pagos que correspondan. El sistema solo descuenta Caja Colombia cuando confirmas la cuenta o efectivo.</p></div></div>}

    <section className="space-y-3"><div><h2 className="text-lg font-semibold">Calendario de pagos</h2><p className="text-sm text-muted-foreground">La cuota inicial se separa del crédito hipotecario estimado. Puedes registrar abonos parciales.</p></div><div className="hidden overflow-x-auto rounded-2xl border md:block"><table className="w-full min-w-[720px] text-sm"><thead className="bg-muted/50 text-left text-xs text-muted-foreground"><tr><th className="p-3">Cuota</th><th className="p-3">Vence</th><th className="p-3 text-right">Programado</th><th className="p-3 text-right">Pagado</th><th className="p-3 text-right">Pendiente</th><th className="p-3">Estado</th><th className="p-3"><span className="sr-only">Acciones</span></th></tr></thead><tbody>{overview.installments.map((item) => <tr key={item.id} className="border-t"><td className="p-3 font-medium">{item.label}</td><td className="p-3 tabular-nums">{dateLabel(item.dueOn)}</td><td className="p-3 text-right tabular-nums">{COP(item.scheduledAmount)}</td><td className="p-3 text-right tabular-nums text-emerald-600">{COP(item.paidAmount)}</td><td className="p-3 text-right tabular-nums">{COP(item.remainingAmount)}</td><td className="p-3"><span className={cn("rounded-full px-2 py-1 text-xs", item.status === "paid" ? "bg-emerald-500/10 text-emerald-600" : item.status === "overdue" ? "bg-amber-500/10 text-amber-600" : item.status === "partial" ? "bg-violet-500/10 text-violet-600" : "bg-muted text-muted-foreground")}>{statusLabel[item.status]}</span></td><td className="p-2">{item.status !== "paid" && item.status !== "cancelled" && <Button type="button" variant="ghost" className="min-h-10" onClick={() => openCreate(item)}>Pagar</Button>}</td></tr>)}</tbody></table></div><div className="space-y-2 md:hidden">{pending.slice(0, 6).map((item) => <div key={item.id} className="rounded-2xl border bg-card p-4"><div className="flex items-start justify-between"><div><p className="font-semibold">{item.label}</p><p className="text-xs text-muted-foreground">Vence {dateLabel(item.dueOn)}</p></div><span className={cn("rounded-full px-2 py-1 text-xs", item.status === "overdue" ? "bg-amber-500/10 text-amber-600" : "bg-muted text-muted-foreground")}>{statusLabel[item.status]}</span></div><div className="mt-3 flex items-end justify-between"><div><p className="text-xs text-muted-foreground">Pendiente</p><p className="font-semibold">{COP(item.remainingAmount)}</p></div><Button type="button" variant="outline" className="min-h-10" onClick={() => openCreate(item)}>Registrar</Button></div></div>)}</div></section>

    <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]"><section className="space-y-3"><div><h2 className="text-lg font-semibold">Pagos registrados</h2><p className="text-sm text-muted-foreground">Los pagos vinculados a Caja Colombia quedan como egreso y pueden corregirse.</p></div>{overview.payments.length === 0 ? <div className="rounded-2xl border border-dashed p-6 text-sm text-muted-foreground">Aún no hay pagos registrados.</div> : <div className="space-y-2">{overview.payments.map((payment) => <article key={payment.id} className="rounded-2xl border bg-card p-4 shadow-sm"><div className="flex items-start justify-between gap-3"><div><p className="font-semibold">{payment.installmentLabel} · {COP(payment.amount)}</p><p className="mt-1 text-xs text-muted-foreground">{dateLabel(payment.paidOn)} · {paymentMethodLabel[payment.paymentMethod]}{payment.walletName ? ` · ${payment.walletName}` : ""}</p></div><div className="flex gap-1"><Button type="button" variant="ghost" size="icon" className="min-h-10 min-w-10" aria-label={`Editar pago de ${payment.installmentLabel}`} onClick={() => setEditing(payment)}><FiEdit2 /></Button><Button type="button" variant="ghost" size="icon" className="min-h-10 min-w-10 text-destructive hover:text-destructive" aria-label={`Eliminar pago de ${payment.installmentLabel}`} onClick={() => setDeleting(payment)}><FiTrash2 /></Button></div></div>{payment.affectsCash ? <p className="mt-3 text-xs text-emerald-600">Descontó Caja Colombia{payment.reference ? ` · Ref. ${payment.reference}` : ""}</p> : <p className="mt-3 text-xs text-muted-foreground">Histórico: no descuenta Caja Colombia{payment.reference ? ` · Ref. ${payment.reference}` : ""}</p>}{payment.notes && <p className="mt-2 text-xs text-muted-foreground">{payment.notes}</p>}</article>)}</div>}</section><section className="space-y-3"><div><h2 className="text-lg font-semibold">Seguimiento</h2><p className="text-sm text-muted-foreground">Hitos y documentos de la compra.</p></div><div className="rounded-2xl border bg-card p-4">{overview.milestones.map((milestone) => <div key={milestone.id} className="flex gap-3 border-b py-3 last:border-0"><div className={cn("mt-0.5", milestone.status === "completed" ? "text-emerald-500" : milestone.status === "in_progress" ? "text-violet-500" : "text-muted-foreground")}><FiCheckCircle /></div><div><p className="text-sm font-medium">{milestone.label}</p><p className="text-xs text-muted-foreground">{milestone.status === "completed" ? dateLabel(milestone.occurredOn) : milestone.status === "in_progress" ? "En curso" : "Pendiente"}</p></div></div>)}</div><div className="rounded-2xl border bg-card p-4"><p className="mb-2 flex items-center gap-2 text-sm font-semibold"><FiFileText /> Documentos de referencia</p>{overview.documents.map((document) => <div key={document.id} className="flex items-center justify-between border-t py-2 text-xs"><span>{document.name}</span><span className="text-muted-foreground">{dateLabel(document.issuedOn)}</span></div>)}</div></section></div>

    <InmueblePaymentDialog open={creating || editing !== null} onOpenChange={(open) => { if (!open) { setCreating(false); setNewInstallmentId(null); setEditing(null); } }} overview={overview} payment={editing ?? undefined} initialInstallmentId={newInstallmentId ?? undefined} onSaved={() => window.location.reload()} />
    <Dialog open={deleting !== null} onOpenChange={(open) => !open && setDeleting(null)}><DialogContent><DialogHeader><DialogTitle>¿Eliminar este pago?</DialogTitle><DialogDescription>Se eliminará el registro del inmueble y, si estaba vinculado, se devolverá automáticamente el saldo a Caja Colombia.</DialogDescription></DialogHeader><DialogFooter><Button type="button" variant="outline" onClick={() => setDeleting(null)} disabled={deletingNow}>Cancelar</Button><Button type="button" variant="destructive" onClick={() => void deletePayment()} disabled={deletingNow}>{deletingNow ? "Eliminando…" : "Sí, eliminar"}</Button></DialogFooter></DialogContent></Dialog>
  </div>;
}
