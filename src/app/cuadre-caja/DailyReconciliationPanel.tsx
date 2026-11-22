"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm, useWatch, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { FiAlertCircle, FiCheckCircle, FiClipboard } from "react-icons/fi";
import { formatCLP } from "@/lib/format";
import { cn } from "@/lib/utils";
import { treasuryDailyReconciliationSchema, type TreasuryDailyReconciliationInput } from "@/lib/schemas";
import type { CashReconciliationOverview } from "@/lib/finance/cash-reconciliation";
import type { TreasuryDailyActivity, TreasuryDailyReconciliation } from "@/lib/finance/treasury-daily-reconciliation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Props = Pick<CashReconciliationOverview, "accounts" | "routes">;
type CloseResponse = { reconciliation: TreasuryDailyReconciliation | null; activity: TreasuryDailyActivity };

function chileToday(): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const values = Object.fromEntries(parts.filter((part) => part.type !== "literal").map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("es-CL", { timeZone: "America/Santiago", day: "numeric", month: "long", year: "numeric" }).format(new Date(`${value}T12:00:00Z`));
}

async function api(url: string, options?: RequestInit): Promise<CloseResponse | null> {
  const response = await fetch(url, options);
  const payload = await response.json().catch(() => null);
  if (!response.ok) throw new Error(typeof payload?.error === "string" ? payload.error : "No fue posible guardar el cierre");
  return payload as CloseResponse | null;
}

function Metric({ label, value, tone = "default" }: { label: string; value: number; tone?: "default" | "in" | "out" }) {
  const style = tone === "in" ? "border-emerald-500/25 bg-emerald-500/[0.06]" : tone === "out" ? "border-rose-500/25 bg-rose-500/[0.06]" : "bg-background";
  return <div className={cn("rounded-xl border p-3", style)}><p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">{label}</p><p className="mt-1 font-mono text-base font-bold">{tone === "in" && value > 0 ? "+" : ""}{formatCLP(value)}</p></div>;
}

export default function DailyReconciliationPanel({ overview }: { overview: Props }) {
  const router = useRouter();
  const formId = useId();
  const today = useMemo(() => chileToday(), []);
  const [selectedDate, setSelectedDate] = useState(today);
  const [close, setClose] = useState<CloseResponse | null>(null);
  const [loadedDate, setLoadedDate] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<{ date: string; message: string } | null>(null);
  const locations = useMemo(() => [
    ...overview.accounts.map((item) => ({ locationType: "bank_account" as const, locationId: item.id, locationName: item.name, expectedAmount: item.balance })),
    ...overview.routes.map((item) => ({ locationType: "route_cash" as const, locationId: item.id, locationName: item.name, expectedAmount: item.physicalCash })),
  ], [overview.accounts, overview.routes]);
  const { register, handleSubmit, reset, control, formState: { errors, isSubmitting } } = useForm<TreasuryDailyReconciliationInput>({
    resolver: zodResolver(treasuryDailyReconciliationSchema) as Resolver<TreasuryDailyReconciliationInput>,
    defaultValues: { reconciledOn: today, notes: "", entries: [] },
    mode: "onSubmit",
    reValidateMode: "onBlur",
  });
  const entries = useWatch({ control, name: "entries", defaultValue: [] });

  useEffect(() => {
    let active = true;
    api(`/api/cuadre-caja/cierres?date=${encodeURIComponent(selectedDate)}`, { cache: "no-store" })
      .then((result) => {
        if (!active) return;
        const response = result!;
        setClose(response);
        const saved = response.reconciliation;
        const sources = saved?.entries ?? locations.map((location) => ({ ...location, actualAmount: location.expectedAmount }));
        reset({ reconciledOn: selectedDate, notes: saved?.notes ?? "", entries: sources.map((item) => ({ locationType: item.locationType, locationId: item.locationId, actualAmount: item.actualAmount })) });
        setLoadedDate(selectedDate);
      })
      .catch((error) => active && setLoadError({ date: selectedDate, message: error instanceof Error ? error.message : "No fue posible cargar el cierre" }));
    return () => { active = false; };
  }, [locations, reset, selectedDate]);

  const saved = close?.reconciliation ?? null;
  const currentError = loadError?.date === selectedDate ? loadError.message : null;
  const loading = loadedDate !== selectedDate && !currentError;
  const activity = close?.activity;
  const expectedEntries = saved?.entries ?? locations;
  const actualAmounts = new Map(entries.map((item) => [`${item.locationType}:${item.locationId}`, item.actualAmount]));
  const expectedTotal = expectedEntries.reduce((sum, item) => sum + item.expectedAmount, 0);
  const actualTotal = expectedEntries.reduce((sum, item) => sum + (actualAmounts.get(`${item.locationType}:${item.locationId}`) ?? 0), 0);
  const difference = actualTotal - expectedTotal;
  const collected = (activity?.cashCollections ?? 0) + (activity?.transferCollections ?? 0);
  const outgoing = (activity?.loans ?? 0) + (activity?.expenses ?? 0) + (activity?.payroll ?? 0);
  const opening = expectedTotal - collected + outgoing;
  const isToday = selectedDate === today;

  const submit = async (values: TreasuryDailyReconciliationInput) => {
    try {
      await api("/api/cuadre-caja/cierres", { method: saved ? "PUT" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(saved ? { ...values, version: saved.version } : values) });
      toast.success(difference === 0 ? "Cierre guardado: el día está cuadrado" : "Cierre guardado con diferencia para revisar");
      router.refresh();
      const updated = await api(`/api/cuadre-caja/cierres?date=${encodeURIComponent(selectedDate)}`, { cache: "no-store" });
      if (!updated) return;
      setClose(updated);
      reset({ reconciledOn: selectedDate, notes: updated.reconciliation?.notes ?? "", entries: updated.reconciliation?.entries.map((item) => ({ locationType: item.locationType, locationId: item.locationId, actualAmount: item.actualAmount })) ?? [] });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No fue posible guardar el cierre");
    }
  };

  return <section className="rounded-3xl border bg-card p-5 shadow-sm sm:p-6" aria-labelledby="daily-close-title">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">Control de cierre</p><h2 id="daily-close-title" className="mt-1 text-lg font-bold">Cuadre diario</h2><p className="mt-1 max-w-2xl text-sm text-muted-foreground">Compara el saldo contabilizado con el dinero real. Este cierre no modifica saldos ni Caja Sistema.</p></div>
      <div className="rounded-lg border bg-background px-3 py-2"><label htmlFor={`${formId}-date`} className="sr-only">Fecha del cierre</label><Input id={`${formId}-date`} type="date" value={selectedDate} onChange={(event) => setSelectedDate(event.target.value)} className="h-8 border-0 bg-transparent p-0 focus-visible:ring-0" /></div>
    </div>
    {loading ? <p className="mt-5 rounded-xl border border-dashed bg-muted/30 p-4 text-sm text-muted-foreground">Cargando cierre…</p> : currentError ? <p role="alert" className="mt-5 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">{currentError}</p> : <>
      {!saved && !isToday && <p role="status" className="mt-5 rounded-xl border border-amber-500/30 bg-amber-500/[0.06] p-4 text-sm text-muted-foreground">No existe una foto de este día. Para que el historial sea confiable, solo puedes iniciar el cierre de hoy. Los cierres guardados se pueden consultar y corregir en cualquier momento.</p>}
      <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Metric label="Inicio estimado" value={opening} /><Metric label="Recaudado hoy" value={collected} tone="in" /><Metric label="Salidas hoy" value={outgoing} tone="out" /><Metric label="Esperado al cierre" value={expectedTotal} /></div>
      <div className="mt-3 grid gap-3 sm:grid-cols-3"><Metric label="Préstamos" value={activity?.loans ?? 0} tone="out" /><Metric label="Gastos y sueldos" value={(activity?.expenses ?? 0) + (activity?.payroll ?? 0)} tone="out" /><Metric label="Traslados internos" value={activity?.transfers ?? 0} /></div>
      <form id={formId} onSubmit={handleSubmit(submit)} className="mt-5 space-y-4">
        <div className={cn("rounded-2xl border p-4", difference === 0 ? "border-emerald-500/25 bg-emerald-500/[0.05]" : "border-rose-500/25 bg-rose-500/[0.05]")}><div className="flex flex-wrap items-center justify-between gap-3"><div className="flex items-start gap-3"><span className={cn("mt-0.5", difference === 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400")}>{difference === 0 ? <FiCheckCircle aria-hidden="true" size={20} /> : <FiAlertCircle aria-hidden="true" size={20} />}</span><div><p className="font-semibold">{difference === 0 ? "Cuadrado" : "Con diferencia"}</p><p className="mt-0.5 text-sm text-muted-foreground">Real {formatCLP(actualTotal)} · Contabilizado {formatCLP(expectedTotal)}</p></div></div><p className={cn("font-mono text-xl font-bold", difference === 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400")}>{difference > 0 ? "+" : ""}{formatCLP(difference)}</p></div></div>
        <div className="overflow-hidden rounded-2xl border"><div className="grid grid-cols-[minmax(0,1fr)_7rem_7rem] gap-2 border-b bg-muted/40 px-3 py-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground sm:grid-cols-[minmax(0,1fr)_9rem_9rem]"><span>Cuenta o efectivo</span><span className="text-right">Sistema</span><span className="text-right">Real</span></div>{expectedEntries.map((item) => { const index = entries.findIndex((entry) => entry.locationType === item.locationType && entry.locationId === item.locationId); const actual = index >= 0 ? entries[index].actualAmount : item.expectedAmount; const itemDifference = actual - item.expectedAmount; return <div key={`${item.locationType}:${item.locationId}`} className="grid grid-cols-[minmax(0,1fr)_7rem_7rem] items-center gap-2 border-b px-3 py-3 last:border-b-0 sm:grid-cols-[minmax(0,1fr)_9rem_9rem]"><div><p className="text-sm font-medium">{item.locationName}</p><p className="text-xs text-muted-foreground">{item.locationType === "bank_account" ? "Cuenta bancaria" : "Efectivo disponible"}</p></div><p className="text-right font-mono text-sm">{formatCLP(item.expectedAmount)}</p><div><Input type="number" min="0" step="1" inputMode="numeric" className={cn("text-right font-mono", itemDifference !== 0 && "border-rose-500/50")} aria-label={`Saldo real de ${item.locationName}`} {...register(`entries.${index}.actualAmount`, { valueAsNumber: true })} /><p className="mt-1 text-right text-[11px] text-destructive">{itemDifference !== 0 ? `${itemDifference > 0 ? "+" : ""}${formatCLP(itemDifference)}` : ""}</p>{errors.entries?.[index]?.actualAmount?.message && <p role="alert" className="text-xs text-destructive">{errors.entries[index]?.actualAmount?.message}</p>}</div></div>; })}</div>
        <div className="space-y-2"><label htmlFor={`${formId}-notes`} className="text-sm font-medium">Nota del cierre <span className="text-muted-foreground">(opcional)</span></label><Input id={`${formId}-notes`} placeholder="Ej. efectivo en poder de trabajador, transferencia pendiente…" {...register("notes")} />{errors.notes?.message && <p role="alert" className="text-xs text-destructive">{errors.notes.message}</p>}</div>
        <input type="hidden" {...register("reconciledOn")} />
        <Button type="submit" className="min-h-11 w-full sm:w-auto" disabled={isSubmitting || (!saved && !isToday) || expectedEntries.length === 0}>{isSubmitting ? "Guardando cierre…" : saved ? "Guardar corrección" : <><FiClipboard aria-hidden="true" />Confirmar cierre</>}</Button>
      </form>
      {saved && <p className="mt-4 text-xs text-muted-foreground">Cierre guardado para {formatDate(saved.reconciledOn)}. Puedes corregir el valor real o la nota; el saldo contabilizado original queda preservado.</p>}
    </>}
  </section>;
}
