"use client";

import { useEffect, useState } from "react";
import { useForm, useWatch, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { z } from "zod";
import { loanEntrySchema, type LoanEntryInput } from "@/lib/schemas";
import type { LoanEntry, LoanPersonOption } from "@/lib/loans/types";
import { rowFingerprint } from "@/lib/utils";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle, DrawerFooter } from "@/components/ui/drawer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editRow?: LoanEntry;
  onSuccess?: () => void;
  people?: LoanPersonOption[];
}

type FormValues = z.infer<typeof loanEntrySchema>;

function todayDDMMYYYY(): string {
  const date = new Date();
  return `${String(date.getDate()).padStart(2, "0")}/${String(date.getMonth() + 1).padStart(2, "0")}/${date.getFullYear()}`;
}

function toInputDate(value: string): string {
  const [day, month, year] = value.split("/");
  return day && month && year ? `${year}-${month}-${day}` : "";
}

function fromInputDate(value: string): string {
  const [year, month, day] = value.split("-");
  return year && month && day ? `${day}/${month}/${year}` : "";
}

function entryFingerprint(entry: LoanEntry): string {
  return rowFingerprint(entry.rawRow ?? [
    entry.fecha,
    entry.persona,
    entry.direction,
    entry.entryType,
    String(entry.monto),
    entry.observaciones,
  ]);
}

function toForm(entry: LoanEntry): FormValues {
  return {
    fecha: entry.fecha,
    personId: entry.personId,
    persona: entry.persona,
    direction: entry.direction,
    entryType: entry.entryType,
    monto: entry.monto,
    observaciones: entry.observaciones,
  };
}

export default function PrestamoDrawer({ open, onOpenChange, editRow, onSuccess, people: peopleProp }: Props) {
  const isEdit = Boolean(editRow);
  const [loadedPeople, setLoadedPeople] = useState<LoanPersonOption[]>(peopleProp ?? []);
  const people = peopleProp ?? loadedPeople;
  const { register, handleSubmit, setValue, reset, control, formState: { errors, isSubmitting } } = useForm<FormValues>({
    resolver: zodResolver(loanEntrySchema) as Resolver<FormValues>,
    defaultValues: {
      fecha: todayDDMMYYYY(),
      personId: undefined,
      persona: "",
      direction: "receivable",
      entryType: "loan",
      monto: 0,
      observaciones: "",
    },
  });
  const direction = useWatch({ control, name: "direction", defaultValue: "receivable" });
  const entryType = useWatch({ control, name: "entryType", defaultValue: "loan" });
  const personId = useWatch({ control, name: "personId" });
  const fecha = useWatch({ control, name: "fecha", defaultValue: todayDDMMYYYY() });

  useEffect(() => {
    if (!peopleProp) setLoadedPeople([]);
  }, [peopleProp]);

  useEffect(() => {
    if (!open || peopleProp) return;
    let active = true;
    fetch("/api/transactions/prestamos", { credentials: "same-origin" })
      .then((response) => response.ok ? response.json() : Promise.reject(new Error("No fue posible cargar las personas")))
      .then((body: { people?: LoanPersonOption[] }) => {
        if (active) setLoadedPeople(Array.isArray(body.people) ? body.people : []);
      })
      .catch(() => {
        if (active) setLoadedPeople([]);
      });
    return () => { active = false; };
  }, [open, peopleProp]);

  useEffect(() => {
    if (open && editRow) reset(toForm(editRow));
    if (open && !editRow) reset({ fecha: todayDDMMYYYY(), personId: undefined, persona: "", direction: "receivable", entryType: "loan", monto: 0, observaciones: "" });
  }, [open, editRow, reset]);

  async function onSubmit(data: LoanEntryInput) {
    try {
      const body: Record<string, unknown> = { ...data };
      if (editRow) {
        body.id = editRow.id;
        body.fingerprint = entryFingerprint(editRow);
      }
      const response = await fetch("/api/transactions/prestamos", {
        method: isEdit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        const message = error?.error?.formErrors?.[0] ?? error?.error ?? "No se pudo guardar el movimiento";
        throw new Error(typeof message === "string" ? message : "Revisa los datos del formulario");
      }
      toast.success(isEdit ? "Movimiento actualizado" : "Movimiento registrado");
      onOpenChange(false);
      onSuccess?.();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Error desconocido");
    }
  }

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle>{isEdit ? "Editar movimiento" : "Nuevo movimiento"}</DrawerTitle>
        </DrawerHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 overflow-y-auto px-4 pb-2">
          <div className="space-y-1">
            <label className="text-sm font-medium">Fecha</label>
            <Input type="date" value={toInputDate(fecha)} onChange={(event) => setValue("fecha", fromInputDate(event.target.value), { shouldValidate: true })} />
            {errors.fecha && <p className="text-xs text-rose-500">{errors.fecha.message}</p>}
          </div>

          <div className="space-y-1">
            <label className="text-sm font-medium">Persona</label>
            <select
              aria-label="Persona del movimiento"
              value={personId ? String(personId) : ""}
              onChange={(event) => {
                const selectedId = event.target.value ? Number(event.target.value) : undefined;
                setValue("personId", selectedId, { shouldValidate: true });
                const selectedPerson = people.find((person) => person.id === selectedId);
                setValue("persona", selectedPerson?.name ?? "", { shouldValidate: true });
              }}
              className="flex h-10 w-full rounded-xl border border-input bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-ring"
            >
              <option value="" disabled={entryType === "payment"}>Nueva persona…</option>
              {people.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
            </select>
            {!personId && entryType === "loan" && <Input placeholder="Nombre de la nueva persona" autoComplete="off" {...register("persona")} />}
            {!personId && entryType === "payment" && <p className="rounded-lg bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">Selecciona una persona existente para aplicar el abono.</p>}
            {personId && <p className="text-xs text-muted-foreground">Seleccionada de tu lista. Esto evita que un error de escritura cree otra deuda.</p>}
            {errors.persona && <p className="text-xs text-rose-500">{errors.persona.message}</p>}
            {errors.personId && <p className="text-xs text-rose-500">{errors.personId.message}</p>}
          </div>

          <div className="space-y-1">
            <label className="text-sm font-medium">Relación</label>
            <div className="grid grid-cols-2 gap-2">
              {(["receivable", "payable"] as const).map((value) => (
                <button key={value} type="button" onClick={() => setValue("direction", value, { shouldValidate: true })} className={cn("min-h-11 rounded-xl border text-sm font-semibold transition-colors", direction === value ? value === "receivable" ? "border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300" : "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300" : "border-input hover:bg-muted")}>
                  {value === "receivable" ? "Me deben" : "Yo debo"}
                </button>
              ))}
            </div>
            {errors.direction && <p className="text-xs text-rose-500">{errors.direction.message}</p>}
          </div>

          <div className="space-y-1">
            <label className="text-sm font-medium">Tipo</label>
            <div className="grid grid-cols-2 gap-2">
              {(["loan", "payment"] as const).map((value) => (
                <button key={value} type="button" onClick={() => setValue("entryType", value, { shouldValidate: true })} className={cn("min-h-11 rounded-xl border text-sm font-semibold transition-colors", entryType === value ? value === "loan" ? "border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300" : "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" : "border-input hover:bg-muted")}>
                  {value === "loan" ? "Préstamo" : "Abono"}
                </button>
              ))}
            </div>
            {errors.entryType && <p className="text-xs text-rose-500">{errors.entryType.message}</p>}
            {entryType === "payment" && !personId && <p className="text-xs text-amber-600 dark:text-amber-300">Un abono debe apuntar a una persona existente para descontar su saldo. Selecciónala arriba.</p>}
          </div>

          <div className="space-y-1">
            <label className="text-sm font-medium">Monto (COP)</label>
            <Input type="number" inputMode="numeric" min="1" step="1" placeholder="0" {...register("monto", { valueAsNumber: true })} />
            {errors.monto && <p className="text-xs text-rose-500">{errors.monto.message}</p>}
          </div>

          <div className="space-y-1">
            <label className="text-sm font-medium">Nota <span className="font-normal text-muted-foreground">(opcional)</span></label>
            <Input placeholder="Ej: abono en efectivo" {...register("observaciones")} />
            {errors.observaciones && <p className="text-xs text-rose-500">{errors.observaciones.message}</p>}
          </div>

          <DrawerFooter className="px-0">
            <Button type="submit" disabled={isSubmitting} className="w-full">{isSubmitting ? "Guardando…" : isEdit ? "Guardar cambios" : "Registrar movimiento"}</Button>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isSubmitting} className="w-full">Cancelar</Button>
          </DrawerFooter>
        </form>
      </DrawerContent>
    </Drawer>
  );
}
