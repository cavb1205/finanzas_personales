"use client";

import { useEffect } from "react";
import { useForm, useWatch, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { realEstatePaymentSchema, type RealEstatePaymentInput } from "@/lib/schemas";
import type { RealEstateOverview, RealEstatePayment } from "@/lib/real-estate/types";
import { realEstatePaymentFingerprint } from "@/lib/real-estate/fingerprint";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

function today() { return new Date().toISOString().slice(0, 10); }
function valuesFor(overview: RealEstateOverview, payment?: RealEstatePayment, initialInstallmentId?: number): RealEstatePaymentInput {
  const selected = overview.installments.find((item) => item.id === initialInstallmentId) ?? overview.nextInstallment;
  return payment ? { installmentId: payment.installmentId, paidOn: payment.paidOn, amount: payment.amount, paymentMethod: payment.paymentMethod, walletId: payment.walletId ?? undefined, affectsCash: payment.affectsCash, reference: payment.reference, notes: payment.notes } : { installmentId: selected?.id ?? overview.installments[0]?.id ?? 0, paidOn: today(), amount: selected?.remainingAmount ?? 0, paymentMethod: "transfer", walletId: overview.wallets[0]?.id, affectsCash: true, reference: "", notes: "" };
}

export default function InmueblePaymentDialog({ open, onOpenChange, overview, payment, initialInstallmentId, onSaved }: { open: boolean; onOpenChange: (open: boolean) => void; overview: RealEstateOverview; payment?: RealEstatePayment; initialInstallmentId?: number; onSaved: () => void }) {
  const editing = Boolean(payment);
  const { register, handleSubmit, reset, control, formState: { errors, isSubmitting } } = useForm<RealEstatePaymentInput>({ resolver: zodResolver(realEstatePaymentSchema) as Resolver<RealEstatePaymentInput>, defaultValues: valuesFor(overview, payment, initialInstallmentId), mode: "onSubmit" });
  const affectsCash = useWatch({ control, name: "affectsCash", defaultValue: payment?.affectsCash ?? true });
  const installmentId = useWatch({ control, name: "installmentId" });
  useEffect(() => { if (open) reset(valuesFor(overview, payment, initialInstallmentId)); }, [open, overview, payment, initialInstallmentId, reset]);
  const installment = overview.installments.find((item) => item.id === installmentId);

  async function submit(data: RealEstatePaymentInput) {
    const body = editing && payment ? { ...data, id: payment.id, fingerprint: realEstatePaymentFingerprint(payment) } : data;
    const response = await fetch("/api/inmueble", { method: editing ? "PUT" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) { toast.error(payload?.error ?? "No se pudo guardar el pago"); return; }
    toast.success(editing ? "Pago actualizado" : "Pago registrado"); onOpenChange(false); onSaved();
  }

  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="max-h-[calc(100svh-1rem)] overflow-y-auto sm:max-w-lg"><DialogHeader><DialogTitle>{editing ? "Editar pago" : "Registrar pago"}</DialogTitle><DialogDescription>{affectsCash ? "Este pago se registrará como egreso y descontará la billetera elegida de Caja Colombia." : "Este pago quedará como histórico y no modificará Caja Colombia."}</DialogDescription></DialogHeader><form id="real-estate-payment-form" className="space-y-4" onSubmit={handleSubmit(submit)}><label className="block space-y-1"><span className="text-sm font-medium">Cuota</span><select className="h-11 w-full rounded-md border bg-background px-3" {...register("installmentId", { valueAsNumber: true })}>{overview.installments.filter((item) => item.status !== "paid" || item.id === payment?.installmentId).map((item) => <option key={item.id} value={item.id}>{item.label} · pendiente {item.remainingAmount.toLocaleString("es-CO")}</option>)}</select>{installment && <span className="text-xs text-muted-foreground">Vence {installment.dueOn} · programado {installment.scheduledAmount.toLocaleString("es-CO")} COP</span>}</label><div className="grid grid-cols-2 gap-3"><label className="block space-y-1"><span className="text-sm font-medium">Fecha de pago</span><Input type="date" {...register("paidOn")} /></label><label className="block space-y-1"><span className="text-sm font-medium">Monto (COP)</span><Input type="number" inputMode="numeric" min={1} step={1} {...register("amount", { valueAsNumber: true })} /></label></div><label className="block space-y-1"><span className="text-sm font-medium">Medio de pago</span><select className="h-11 w-full rounded-md border bg-background px-3" {...register("paymentMethod")}><option value="transfer">Transferencia</option><option value="pse">PSE</option><option value="cash">Efectivo</option><option value="other">Otro</option></select></label><label className="flex min-h-11 items-center gap-3 rounded-xl border p-3"><input type="checkbox" className="h-4 w-4" {...register("affectsCash")} /><span><span className="block text-sm font-medium">Descontar de Caja Colombia</span><span className="block text-xs text-muted-foreground">Actívalo para reflejar la salida en banco o efectivo.</span></span></label>{affectsCash && <label className="block space-y-1"><span className="text-sm font-medium">Cuenta o efectivo</span><select className="h-11 w-full rounded-md border bg-background px-3" {...register("walletId", { valueAsNumber: true })}>{overview.wallets.map((wallet) => <option key={wallet.id} value={wallet.id}>{wallet.name} · disponible {wallet.balance.toLocaleString("es-CO")} COP</option>)}</select></label>}<div className="grid grid-cols-2 gap-3"><label className="block space-y-1"><span className="text-sm font-medium">Referencia</span><Input {...register("reference")} /></label><label className="block space-y-1"><span className="text-sm font-medium">Nota</span><Input {...register("notes")} /></label></div>{Object.keys(errors).length > 0 && <p role="alert" className="text-sm text-destructive">Revisa los campos del pago.</p>}</form><DialogFooter><Button type="button" variant="ghost" onClick={() => onOpenChange(false)} disabled={isSubmitting}>Cancelar</Button><Button type="submit" form="real-estate-payment-form" disabled={isSubmitting}>{isSubmitting ? "Guardando…" : editing ? "Guardar cambios" : "Registrar pago"}</Button></DialogFooter></DialogContent></Dialog>;
}
