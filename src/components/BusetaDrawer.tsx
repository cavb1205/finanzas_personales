"use client";

import { useEffect, useState } from "react";
import { useForm, useWatch, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { busetaSchema, type BusetaInput } from "@/lib/schemas";
import type { BusetaEntryStatus, BusetaLedgerEntry } from "@/lib/finance/busetas";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle, DrawerFooter } from "@/components/ui/drawer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editRow?: BusetaLedgerEntry;
  onSuccess?: () => void;
}

const API = "/api/busetas/entries";

function todayDDMMYYYY(): string {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
}
function toInputDate(ddmmyyyy: string): string {
  const [dd, mm, yyyy] = ddmmyyyy.split("/");
  return dd && mm && yyyy ? `${yyyy}-${mm}-${dd}` : "";
}
function fromInputDate(yyyymmdd: string): string {
  const [yyyy, mm, dd] = yyyymmdd.split("-");
  return dd && mm && yyyy ? `${dd}/${mm}/${yyyy}` : "";
}
function emptyValues(): BusetaInput {
  return { fecha: todayDDMMYYYY(), buseta: "", ruta: "", pasajeros: 0, precioPasaje: 0, brutoTotal: 0, acpm: 0, basico: 0, varios: 0, montajeLlanta: 0, otros: 0, totalGastos: 0, netoTotal: 0, nota: "" };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function NumberField({ label, name, register, error }: { label: string; name: string; register: any; error?: string }) {
  return <div className="space-y-1"><label className="text-xs font-medium text-muted-foreground">{label}</label><Input type="number" inputMode="numeric" min="0" step="1" placeholder="0" {...register(name, { valueAsNumber: true })} />{error && <p className="text-xs text-rose-400">{error}</p>}</div>;
}

export default function BusetaDrawer({ open, onOpenChange, editRow, onSuccess }: Props) {
  const isEdit = Boolean(editRow);
  const [reviewStatus, setReviewStatus] = useState<BusetaEntryStatus>(() => open && editRow ? (editRow.status === "pending_review" ? "confirmed" : editRow.status) : "confirmed");
  const [statusSource, setStatusSource] = useState<typeof editRow | "closed">(open ? editRow : "closed");
  const { register, handleSubmit, reset, setValue, control, formState: { errors, isSubmitting } } = useForm<BusetaInput>({
    resolver: zodResolver(busetaSchema) as Resolver<BusetaInput>,
    defaultValues: emptyValues(),
  });

  useEffect(() => {
    if (open && editRow) {
      reset({ fecha: editRow.fecha, buseta: editRow.buseta, ruta: editRow.ruta, pasajeros: editRow.pasajeros, precioPasaje: editRow.precioPasaje, brutoTotal: editRow.brutoTotal, acpm: editRow.acpm, basico: editRow.basico, varios: editRow.varios, montajeLlanta: editRow.montajeLlanta, otros: editRow.otros, totalGastos: editRow.totalGastos, netoTotal: editRow.netoTotal, nota: editRow.nota });
    } else if (open) {
      reset(emptyValues());
    }
  }, [open, editRow, reset]);

  // Abrir una boleta desde "Revisar y confirmar" debe dejar lista la
  // acción esperada; el usuario todavía puede elegir Pendiente o Rechazado.
  const currentStatusSource = open ? editRow : "closed";
  if (statusSource !== currentStatusSource) {
    setStatusSource(currentStatusSource);
    if (open) setReviewStatus(editRow ? (editRow.status === "pending_review" ? "confirmed" : editRow.status) : "confirmed");
  }

  const fechaValue = useWatch({ control, name: "fecha" });

  async function onSubmit(data: BusetaInput) {
    const payload = {
      occurredOn: data.fecha,
      entryType: "trip" as const,
      vehicleCode: data.buseta,
      routeCode: data.ruta || null,
      // A manual correction uses the value entered in the form, not stale registers from the image.
      reportedPassengers: data.pasajeros,
      registerDeparture: null,
      registerArrival: null,
      fareAmount: data.precioPasaje,
      grossAmount: data.brutoTotal,
      acpmAmount: data.acpm,
      basicoAmount: data.basico,
      variosAmount: data.varios,
      montajeLlantaAmount: data.montajeLlanta,
      otrosAmount: data.otros,
      status: reviewStatus,
      confidence: editRow?.confidence ?? "high",
      notes: data.nota,
    };
    try {
      const body = isEdit && editRow ? { ...payload, id: editRow.id, version: editRow.version } : payload;
      const response = await fetch(API, { method: isEdit ? "PUT" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result?.error ?? "Error al guardar");
      toast.success(isEdit ? "Registro actualizado" : "Registro agregado");
      onOpenChange(false);
      onSuccess?.();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Error desconocido");
    }
  }

  return <Drawer open={open} onOpenChange={onOpenChange}><DrawerContent><DrawerHeader><DrawerTitle>{isEdit ? editRow?.status === "pending_review" ? "Revisar reporte" : "Editar viaje" : "Nuevo viaje"}</DrawerTitle></DrawerHeader><form id="buseta-entry-form" onSubmit={handleSubmit(onSubmit)} className="space-y-4 overflow-y-auto px-4 pb-2">
    {isEdit && <div className="space-y-1"><label className="text-sm font-medium">Estado del reporte</label><select className="h-11 w-full rounded-md border bg-background px-3" value={reviewStatus} onChange={(event) => setReviewStatus(event.target.value as BusetaEntryStatus)}><option value="confirmed">Confirmado e incluir en totales</option><option value="pending_review">Pendiente de revisión</option><option value="rejected">Rechazado</option></select></div>}
    <div className="grid grid-cols-2 gap-3"><div className="space-y-1"><label className="text-sm font-medium">Fecha</label><Input type="date" value={toInputDate(fechaValue)} onChange={(event) => setValue("fecha", fromInputDate(event.target.value), { shouldValidate: true })} />{errors.fecha && <p className="text-xs text-rose-400">{errors.fecha.message}</p>}</div><div className="space-y-1"><label className="text-sm font-medium">Buseta (opcional)</label><Input placeholder="Ej: 445" {...register("buseta")} />{errors.buseta && <p className="text-xs text-rose-400">{errors.buseta.message}</p>}</div></div>
    <div className="space-y-1"><label className="text-sm font-medium">Ruta (opcional)</label><Input placeholder="Ej: 43" {...register("ruta")} /></div>
    <p className="pt-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Ingresos</p>
    <div className="grid grid-cols-3 gap-3"><NumberField label="Pasajeros" name="pasajeros" register={register} error={errors.pasajeros?.message} /><NumberField label="Precio pasaje" name="precioPasaje" register={register} /><NumberField label="Bruto total" name="brutoTotal" register={register} /></div>
    <p className="pt-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Gastos</p>
    <div className="grid grid-cols-3 gap-3"><NumberField label="ACPM" name="acpm" register={register} /><NumberField label="Básico" name="basico" register={register} /><NumberField label="Varios" name="varios" register={register} /><NumberField label="Montaje llanta" name="montajeLlanta" register={register} /><NumberField label="Otros" name="otros" register={register} /></div>
    <p className="pt-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Resultado calculado</p><p className="rounded-lg bg-muted/50 px-3 py-2 text-sm">El total de gastos y el neto se calculan automáticamente al guardar.</p>
    <div className="space-y-1"><label className="text-sm font-medium">Nota</label><Input placeholder="Opcional" {...register("nota")} /></div>
  </form><DrawerFooter><Button type="submit" form="buseta-entry-form" disabled={isSubmitting} className="w-full">{isSubmitting ? "Guardando…" : isEdit && editRow?.status === "pending_review" && reviewStatus === "confirmed" ? "Confirmar reporte" : isEdit ? "Guardar cambios" : "Agregar viaje"}</Button><Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isSubmitting} className="w-full">Cancelar</Button></DrawerFooter></DrawerContent></Drawer>;
}
