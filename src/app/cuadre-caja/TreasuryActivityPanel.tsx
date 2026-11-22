"use client";

import { useEffect, useId, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm, useWatch, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { FiBriefcase, FiCreditCard, FiDollarSign, FiEdit2, FiPlus, FiRepeat } from "react-icons/fi";
import { formatCLP } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  treasuryCashMovementSchema,
  treasuryCollectionReportSchema,
  type TreasuryCashMovementInput,
  type TreasuryCollectionReportInput,
} from "@/lib/schemas";
import type { CashReconciliationOverview } from "@/lib/finance/cash-reconciliation";
import type { TreasuryActivity, TreasuryCollectionReport } from "@/lib/finance/treasury-movements";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

type Props = Pick<CashReconciliationOverview, "accounts" | "routes" | "workers" | "recentReports" | "recentActivity">;
type RequestMethod = "POST" | "PUT";

function chileToday(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Santiago",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.filter((part) => part.type !== "literal").map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function latestCollectionDate(): string {
  const value = chileToday();
  const date = new Date(`${value}T12:00:00Z`);
  // Los reportes de trabajadores son de lunes a sábado. Si se abre el
  // formulario un domingo, proponemos automáticamente el sábado anterior.
  if (date.getUTCDay() === 0) date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("es-CL", { timeZone: "America/Santiago", day: "numeric", month: "short" }).format(new Date(`${value}T12:00:00Z`));
}

async function request(url: string, method: RequestMethod, body: unknown): Promise<void> {
  const response = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (response.ok) return;
  const payload = await response.json().catch(() => null);
  throw new Error(typeof payload?.error === "string" ? payload.error : "No fue posible guardar el cambio");
}

function ErrorMessage({ id, message }: { id: string; message?: string }) {
  return message ? <p id={id} role="alert" className="text-xs text-destructive">{message}</p> : null;
}

function CollectionDialog({
  overview,
  editing,
  onClose,
}: {
  overview: Props;
  editing: TreasuryCollectionReport | null | "new";
  onClose: () => void;
}) {
  const formId = useId();
  const router = useRouter();
  const isOpen = editing !== null;
  const isEditing = editing !== "new" && editing !== null;
  const firstWorker = overview.workers.find((item) => item.routeIds.length > 0) ?? overview.workers[0];
  const firstRoute = firstWorker?.routeIds[0] ?? overview.routes[0]?.id ?? 0;
  const {
    register,
    handleSubmit,
    reset,
    setValue,
    control,
    formState: { errors, isSubmitting },
  } = useForm<TreasuryCollectionReportInput>({
    resolver: zodResolver(treasuryCollectionReportSchema) as Resolver<TreasuryCollectionReportInput>,
    defaultValues: {
      occurredOn: latestCollectionDate(),
      workerId: firstWorker?.id ?? 0,
      routeId: firstRoute,
      cashAmount: 0,
      transferAmount: 0,
      bankAccountId: null,
      notes: "",
    },
    mode: "onSubmit",
    reValidateMode: "onBlur",
  });
  const workerId = useWatch({ control, name: "workerId", defaultValue: firstWorker?.id ?? 0 });
  const routeId = useWatch({ control, name: "routeId", defaultValue: firstRoute });
  const transferAmount = useWatch({ control, name: "transferAmount", defaultValue: 0 });
  const bankAccountId = useWatch({ control, name: "bankAccountId", defaultValue: null });
  const worker = overview.workers.find((item) => item.id === workerId);
  const allowedRoutes = overview.routes.filter((route) => worker?.routeIds.includes(route.id));

  useEffect(() => {
    if (!isOpen) return;
    if (isEditing) {
      reset({
        occurredOn: editing.occurredOn,
        workerId: editing.workerId,
        routeId: editing.routeId,
        cashAmount: editing.cashAmount,
        transferAmount: editing.transferAmount,
        bankAccountId: editing.bankAccountId,
        notes: editing.notes,
      });
      return;
    }
    const selectedWorker = overview.workers.find((item) => item.routeIds.length > 0) ?? overview.workers[0];
    reset({
      occurredOn: latestCollectionDate(),
      workerId: selectedWorker?.id ?? 0,
      routeId: selectedWorker?.routeIds[0] ?? overview.routes[0]?.id ?? 0,
      cashAmount: 0,
      transferAmount: 0,
      bankAccountId: null,
      notes: "",
    });
  }, [editing, isEditing, isOpen, overview.routes, overview.workers, reset]);

  useEffect(() => {
    if (allowedRoutes.length > 0 && !allowedRoutes.some((route) => route.id === routeId)) {
      setValue("routeId", allowedRoutes[0].id, { shouldValidate: true });
    }
  }, [allowedRoutes, routeId, setValue]);

  const submit = async (values: TreasuryCollectionReportInput) => {
    try {
      await request(
        "/api/cuadre-caja/recaudos",
        isEditing ? "PUT" : "POST",
        isEditing ? { ...values, id: editing.id, version: editing.version } : values
      );
      toast.success(isEditing ? "Recaudo corregido y saldos actualizados" : "Recaudo registrado y saldos actualizados");
      onClose();
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No fue posible guardar el recaudo");
    }
  };

  const selectWorker = (value: string) => {
    const id = Number(value);
    const next = overview.workers.find((item) => item.id === id);
    setValue("workerId", id, { shouldValidate: true, shouldDirty: true });
    if (next?.routeIds[0]) setValue("routeId", next.routeIds[0], { shouldValidate: true, shouldDirty: true });
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{isEditing ? "Corregir recaudo" : "Registrar recaudo"}</DialogTitle>
          <DialogDescription>
            El efectivo aumenta el disponible de la ruta; las transferencias aumentan la cuenta elegida. Caja Sistema no cambia.
          </DialogDescription>
        </DialogHeader>
        {overview.workers.length === 0 || overview.routes.length === 0 ? (
          <p role="alert" className="rounded-xl border border-amber-500/30 bg-amber-500/[0.06] p-3 text-sm text-muted-foreground">
            Crea una ruta y un trabajador con esa ruta asignada antes de registrar recaudos.
          </p>
        ) : (
          <form id={formId} onSubmit={handleSubmit(submit)} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <label htmlFor={`${formId}-date`} className="text-sm font-medium">Fecha</label>
                <Input id={`${formId}-date`} type="date" {...register("occurredOn")} aria-invalid={Boolean(errors.occurredOn)} />
                <ErrorMessage id={`${formId}-date-error`} message={errors.occurredOn?.message} />
              </div>
              <div className="space-y-2">
                <label htmlFor={`${formId}-worker`} className="text-sm font-medium">Trabajador</label>
                <select id={`${formId}-worker`} className="h-10 w-full rounded-lg border bg-background px-3 text-sm" value={workerId} onChange={(event) => selectWorker(event.target.value)}>
                  {overview.workers.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                </select>
              </div>
            </div>
            <div className="space-y-2">
              <label htmlFor={`${formId}-route`} className="text-sm font-medium">Ruta</label>
              <select id={`${formId}-route`} className="h-10 w-full rounded-lg border bg-background px-3 text-sm" value={routeId} onChange={(event) => setValue("routeId", Number(event.target.value), { shouldValidate: true, shouldDirty: true })}>
                {allowedRoutes.map((route) => <option key={route.id} value={route.id}>{route.name}</option>)}
              </select>
              {allowedRoutes.length === 0 && <p role="alert" className="text-xs text-destructive">Este trabajador no tiene una ruta asignada. Edítalo desde Sueldos antes de registrar el recaudo.</p>}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2 rounded-xl border border-emerald-500/25 bg-emerald-500/[0.05] p-3">
                <label htmlFor={`${formId}-cash`} className="text-sm font-semibold">Efectivo</label>
                <Input id={`${formId}-cash`} type="number" min="0" step="1" inputMode="numeric" className="bg-background" {...register("cashAmount", { valueAsNumber: true })} aria-invalid={Boolean(errors.cashAmount)} />
                <p className="text-xs text-muted-foreground">Queda disponible para prestar.</p>
                <ErrorMessage id={`${formId}-cash-error`} message={errors.cashAmount?.message} />
              </div>
              <div className="space-y-2 rounded-xl border border-sky-500/25 bg-sky-500/[0.05] p-3">
                <label htmlFor={`${formId}-transfer`} className="text-sm font-semibold">Transferencias</label>
                <Input id={`${formId}-transfer`} type="number" min="0" step="1" inputMode="numeric" className="bg-background" {...register("transferAmount", { valueAsNumber: true })} aria-invalid={Boolean(errors.transferAmount)} />
                <p className="text-xs text-muted-foreground">Suma a la cuenta seleccionada.</p>
              </div>
            </div>
            {transferAmount > 0 && (
              <div className="space-y-2">
                <label htmlFor={`${formId}-bank`} className="text-sm font-medium">Cuenta que recibió la transferencia</label>
                <select id={`${formId}-bank`} className="h-10 w-full rounded-lg border bg-background px-3 text-sm" value={bankAccountId ?? ""} onChange={(event) => setValue("bankAccountId", event.target.value ? Number(event.target.value) : null, { shouldValidate: true, shouldDirty: true })} aria-invalid={Boolean(errors.bankAccountId)}>
                  <option value="">Selecciona una cuenta</option>
                  {overview.accounts.map((account) => <option key={account.id} value={account.id}>{account.name} · {formatCLP(account.balance)}</option>)}
                </select>
                <ErrorMessage id={`${formId}-bank-error`} message={errors.bankAccountId?.message} />
              </div>
            )}
            <div className="space-y-2">
              <label htmlFor={`${formId}-notes`} className="text-sm font-medium">Nota <span className="text-muted-foreground">(opcional)</span></label>
              <Input id={`${formId}-notes`} placeholder="Ej. reporte recibido por WhatsApp" {...register("notes")} />
            </div>
          </form>
        )}
        <DialogFooter>
          <Button type="button" variant="ghost" className="min-h-11" onClick={onClose} disabled={isSubmitting}>Cancelar</Button>
          <Button type="submit" form={formId} className="min-h-11" disabled={isSubmitting || overview.workers.length === 0 || overview.routes.length === 0 || allowedRoutes.length === 0}>{isSubmitting ? "Guardando…" : isEditing ? "Guardar corrección" : "Registrar recaudo"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function MovementDialog({
  overview,
  editing,
  onClose,
}: {
  overview: Props;
  editing: TreasuryActivity | null | "new";
  onClose: () => void;
}) {
  const formId = useId();
  const router = useRouter();
  const isOpen = editing !== null;
  const isEditing = editing !== "new" && editing !== null;
  const locations = [
    ...overview.accounts.map((item) => ({ key: `bank_account:${item.id}`, type: "bank_account" as const, id: item.id, name: item.name, amount: item.balance, label: `Cuenta · ${item.name}` })),
    ...overview.routes.map((item) => ({ key: `route_cash:${item.id}`, type: "route_cash" as const, id: item.id, name: item.name, amount: item.physicalCash, label: `Efectivo · ${item.name}` })),
  ];
  const defaultSource = locations[0];
  const { register, handleSubmit, reset, setValue, control, formState: { errors, isSubmitting } } = useForm<TreasuryCashMovementInput>({
    resolver: zodResolver(treasuryCashMovementSchema) as Resolver<TreasuryCashMovementInput>,
    defaultValues: { occurredOn: chileToday(), movementType: "expense", sourceType: defaultSource?.type ?? "bank_account", sourceId: defaultSource?.id ?? 0, destinationType: null, destinationId: null, amount: 0, description: "" },
    mode: "onSubmit",
    reValidateMode: "onBlur",
  });
  const movementType = useWatch({ control, name: "movementType", defaultValue: "expense" });
  const sourceType = useWatch({ control, name: "sourceType", defaultValue: defaultSource?.type ?? "bank_account" });
  const sourceId = useWatch({ control, name: "sourceId", defaultValue: defaultSource?.id ?? 0 });
  const destinationType = useWatch({ control, name: "destinationType", defaultValue: null });
  const destinationId = useWatch({ control, name: "destinationId", defaultValue: null });

  useEffect(() => {
    if (!isOpen) return;
    if (isEditing) {
      const movementType = editing.kind === "loan" || editing.kind === "expense" || editing.kind === "transfer" ? editing.kind : "expense";
      reset({
        occurredOn: editing.occurredOn,
        movementType,
        sourceType: editing.sourceType,
        sourceId: editing.sourceId,
        destinationType: editing.destinationType,
        destinationId: editing.destinationId,
        amount: editing.amount,
        description: editing.description,
      });
      return;
    }
    reset({ occurredOn: chileToday(), movementType: "expense", sourceType: defaultSource?.type ?? "bank_account", sourceId: defaultSource?.id ?? 0, destinationType: null, destinationId: null, amount: 0, description: "" });
  }, [defaultSource?.id, defaultSource?.type, editing, isEditing, isOpen, reset]);

  const chooseLocation = (value: string, target: "source" | "destination") => {
    const location = locations.find((item) => item.key === value);
    if (!location) return;
    if (target === "source") {
      setValue("sourceType", location.type, { shouldValidate: true, shouldDirty: true });
      setValue("sourceId", location.id, { shouldValidate: true, shouldDirty: true });
      return;
    }
    setValue("destinationType", location.type, { shouldValidate: true, shouldDirty: true });
    setValue("destinationId", location.id, { shouldValidate: true, shouldDirty: true });
  };

  const submit = async (values: TreasuryCashMovementInput) => {
    try {
      await request(
        "/api/cuadre-caja/movimientos",
        isEditing ? "PUT" : "POST",
        isEditing ? { ...values, id: editing.id, version: editing.version } : values
      );
      toast.success(isEditing ? "Movimiento corregido y saldos actualizados" : values.movementType === "loan" ? "Préstamo registrado y descontado" : values.movementType === "expense" ? "Gasto registrado y descontado" : "Traslado interno registrado");
      onClose();
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No fue posible guardar el movimiento");
    }
  };

  const sourceKey = `${sourceType}:${sourceId}`;
  const destinationKey = destinationType && destinationId ? `${destinationType}:${destinationId}` : "";

  return (
    <Dialog open={isOpen} onOpenChange={(visible) => !visible && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{isEditing ? "Corregir salida o traslado" : "Registrar salida o traslado"}</DialogTitle>
          <DialogDescription>{isEditing ? "Se revierte el efecto anterior y se aplica esta corrección en un único cambio seguro." : "Los préstamos y gastos reducen una fuente. Un traslado solo cambia dónde está el dinero."}</DialogDescription>
        </DialogHeader>
        <form id={formId} onSubmit={handleSubmit(submit)} className="space-y-4">
          <div className="grid grid-cols-3 gap-2">
            {([['loan', 'Préstamo'], ['expense', 'Gasto'], ['transfer', 'Traslado']] as const).map(([type, label]) => (
              <button key={type} type="button" onClick={() => { setValue("movementType", type, { shouldValidate: true, shouldDirty: true }); if (type !== "transfer") { setValue("destinationType", null); setValue("destinationId", null); } }} className={cn("min-h-11 rounded-lg border px-2 text-xs font-semibold", movementType === type ? "border-primary bg-primary text-primary-foreground" : "bg-background hover:bg-muted")}>{label}</button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2"><label htmlFor={`${formId}-date`} className="text-sm font-medium">Fecha</label><Input id={`${formId}-date`} type="date" {...register("occurredOn")} /></div>
            <div className="space-y-2"><label htmlFor={`${formId}-amount`} className="text-sm font-medium">Monto</label><Input id={`${formId}-amount`} type="number" min="1" step="1" inputMode="numeric" {...register("amount", { valueAsNumber: true })} aria-invalid={Boolean(errors.amount)} /><ErrorMessage id={`${formId}-amount-error`} message={errors.amount?.message} /></div>
          </div>
          <div className="space-y-2"><label htmlFor={`${formId}-source`} className="text-sm font-medium">Sale desde</label><select id={`${formId}-source`} className="h-10 w-full rounded-lg border bg-background px-3 text-sm" value={sourceKey} onChange={(event) => chooseLocation(event.target.value, "source")}>{locations.map((location) => <option key={location.key} value={location.key}>{location.label} · {formatCLP(location.amount)}</option>)}</select></div>
          {movementType === "transfer" && <div className="space-y-2"><label htmlFor={`${formId}-destination`} className="text-sm font-medium">Entra a</label><select id={`${formId}-destination`} className="h-10 w-full rounded-lg border bg-background px-3 text-sm" value={destinationKey} onChange={(event) => chooseLocation(event.target.value, "destination")} aria-invalid={Boolean(errors.destinationId)}><option value="">Selecciona destino</option>{locations.filter((location) => location.key !== sourceKey).map((location) => <option key={location.key} value={location.key}>{location.label} · {formatCLP(location.amount)}</option>)}</select><ErrorMessage id={`${formId}-destination-error`} message={errors.destinationId?.message} /></div>}
          <div className="space-y-2"><label htmlFor={`${formId}-description`} className="text-sm font-medium">Descripción</label><Input id={`${formId}-description`} placeholder={movementType === "loan" ? "Ej. préstamo cliente" : movementType === "expense" ? "Ej. gasto operativo" : "Ej. depósito de efectivo"} {...register("description")} aria-invalid={Boolean(errors.description)} /><ErrorMessage id={`${formId}-description-error`} message={errors.description?.message} /></div>
        </form>
        <DialogFooter><Button type="button" variant="ghost" className="min-h-11" onClick={onClose} disabled={isSubmitting}>Cancelar</Button><Button type="submit" form={formId} className="min-h-11" disabled={isSubmitting}>{isSubmitting ? "Guardando…" : isEditing ? "Guardar corrección" : "Confirmar"}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function TreasuryActivityPanel({ overview }: { overview: Props }) {
  const [collectionDialog, setCollectionDialog] = useState<TreasuryCollectionReport | null | "new">(null);
  const [movementDialog, setMovementDialog] = useState<TreasuryActivity | null | "new">(null);

  return (
    <section className="rounded-3xl border bg-card p-5 shadow-sm sm:p-6" aria-labelledby="treasury-activity-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">Operación diaria</p><h2 id="treasury-activity-title" className="mt-1 text-lg font-bold">Recaudos y movimientos</h2><p className="mt-1 text-sm text-muted-foreground">Registra el reporte diario sin modificar Caja Sistema.</p></div>
        <div className="flex gap-2"><Button type="button" className="min-h-10" onClick={() => setCollectionDialog("new")}><FiPlus aria-hidden="true" />Recaudo</Button><Button type="button" variant="outline" className="min-h-10" onClick={() => setMovementDialog("new")}><FiRepeat aria-hidden="true" />Salida</Button></div>
      </div>
      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <div><h3 className="text-sm font-semibold">Recaudos recientes</h3>{overview.recentReports.length === 0 ? <p className="mt-3 rounded-xl border border-dashed bg-muted/30 p-4 text-sm text-muted-foreground">Aún no hay reportes. El primer recaudo aumentará efectivo o banco según corresponda.</p> : <ul className="mt-3 space-y-2">{overview.recentReports.map((report) => <li key={report.id} className="rounded-xl border bg-background p-3"><div className="flex items-start justify-between gap-3"><div><p className="font-medium text-sm">{report.workerName} · {report.routeName}</p><p className="mt-1 text-xs text-muted-foreground">{formatDate(report.occurredOn)}{report.notes ? ` · ${report.notes}` : ""}</p></div><Button type="button" variant="ghost" size="sm" className="min-h-9" aria-label={`Editar recaudo de ${report.workerName}`} onClick={() => setCollectionDialog(report)}><FiEdit2 aria-hidden="true" /></Button></div><div className="mt-3 flex flex-wrap gap-2 text-xs"><span className="rounded-md bg-emerald-500/10 px-2 py-1 font-mono text-emerald-700 dark:text-emerald-400">Efectivo {formatCLP(report.cashAmount)}</span>{report.transferAmount > 0 && <span className="rounded-md bg-sky-500/10 px-2 py-1 font-mono text-sky-700 dark:text-sky-400">Transfer. {formatCLP(report.transferAmount)} · {report.bankAccountName}</span>}</div></li>)}</ul>}</div>
        <div><h3 className="text-sm font-semibold">Últimas salidas y traslados</h3>{overview.recentActivity.length === 0 ? <p className="mt-3 rounded-xl border border-dashed bg-muted/30 p-4 text-sm text-muted-foreground">Los préstamos, gastos y traslados quedarán registrados aquí.</p> : <ul className="mt-3 space-y-2">{overview.recentActivity.map((movement) => { const canEdit = movement.kind !== "payroll"; return <li key={`${movement.kind}-${movement.id}`} className="flex items-start justify-between gap-3 rounded-xl border bg-background p-3"><div className="flex min-w-0 gap-2"><span className={cn("mt-0.5 text-muted-foreground", movement.kind === "loan" ? "text-violet-600 dark:text-violet-400" : movement.kind === "expense" ? "text-rose-600 dark:text-rose-400" : "text-sky-600 dark:text-sky-400")}>{movement.kind === "loan" ? <FiBriefcase aria-hidden="true" /> : movement.kind === "expense" ? <FiDollarSign aria-hidden="true" /> : <FiCreditCard aria-hidden="true" />}</span><div className="min-w-0"><p className="text-sm font-medium">{movement.title}</p><p className="mt-1 truncate text-xs text-muted-foreground">{formatDate(movement.occurredOn)} · {movement.detail}</p></div></div><div className="flex shrink-0 items-center gap-1"><p className="font-mono text-sm font-semibold">{formatCLP(movement.amount)}</p>{canEdit ? <Button type="button" variant="ghost" size="sm" className="min-h-9" aria-label={`Editar ${movement.title}: ${movement.description}`} onClick={() => setMovementDialog(movement)}><FiEdit2 aria-hidden="true" /></Button> : null}</div></li>; })}</ul>}</div>
      </div>
      <CollectionDialog overview={overview} editing={collectionDialog} onClose={() => setCollectionDialog(null)} />
      <MovementDialog overview={overview} editing={movementDialog} onClose={() => setMovementDialog(null)} />
    </section>
  );
}
