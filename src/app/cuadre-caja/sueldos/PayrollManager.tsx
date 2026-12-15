"use client";

import { useEffect, useId, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm, useWatch, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import {
  FiArchive,
  FiArrowLeft,
  FiCheckCircle,
  FiDollarSign,
  FiEdit2,
  FiPlus,
  FiUsers,
} from "react-icons/fi";
import { formatCLP } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  treasuryPayrollDaysSchema,
  treasuryWorkerSchema,
  type TreasuryPayrollDaysInput,
  type TreasuryWorkerInput,
} from "@/lib/schemas";
import type { PayrollWorker, TreasuryPayrollOverview, TreasuryPayrollWeekSummary } from "@/lib/finance/treasury-payroll";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

const dayLabels = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

type RequestMethod = "POST" | "PUT" | "DELETE";

async function request(url: string, method: RequestMethod, body: unknown): Promise<void> {
  const response = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  if (response.ok) return;

  const payload = await response.json().catch(() => null);
  throw new Error(
    typeof payload?.error === "string" ? payload.error : "No fue posible guardar el cambio"
  );
}

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;

  return (
    <p id={id} role="alert" className="text-xs text-destructive">
      {message}
    </p>
  );
}

function formatDateInChile(date: string, options: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat("es-CL", { timeZone: "America/Santiago", ...options }).format(
    new Date(`${date}T12:00:00Z`)
  );
}

function weekRangeLabel(week: TreasuryPayrollWeekSummary): string {
  const start = formatDateInChile(week.weekStart, { day: "numeric", month: "short" });
  const end = formatDateInChile(week.weekEnd, { day: "numeric", month: "short" });
  return `${start} – ${end}`;
}

function WeekNavigation({ weeks, selectedWeekStart }: { weeks: TreasuryPayrollWeekSummary[]; selectedWeekStart: string }) {
  return (
    <section className="rounded-2xl border border-amber-500/25 bg-amber-500/[0.05] p-4 sm:p-5" aria-labelledby="payroll-weeks-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-amber-700 dark:text-amber-400">Control de semanas</p>
          <h2 id="payroll-weeks-title" className="mt-1 text-lg font-bold">Semanas abiertas y pendientes</h2>
          <p className="mt-1 text-sm leading-5 text-muted-foreground">Una semana no desaparece al cambiar el lunes: queda disponible para corregir recaudos y pagarla.</p>
        </div>
        <span className="rounded-full bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-700 dark:text-amber-400">{weeks.filter((week) => week.status === "open" && week.pendingSalary > 0).length} pendiente{weeks.filter((week) => week.status === "open" && week.pendingSalary > 0).length === 1 ? "" : "s"}</span>
      </div>
      <div className="mt-4 flex gap-2 overflow-x-auto pb-1">
        {weeks.map((week) => {
          const selected = week.weekStart === selectedWeekStart;
          const isOpen = week.status === "open";
          return (
            <Link key={week.weekStart} href={`/cuadre-caja/sueldos?semana=${week.weekStart}`} className={cn("min-w-[12rem] shrink-0 rounded-xl border px-3 py-3 transition-colors", selected ? "border-sky-500 bg-sky-500/10" : "border-border bg-background hover:bg-muted/60")} aria-current={selected ? "page" : undefined}>
              <span className="block text-xs font-semibold">Semana {weekRangeLabel(week)}</span>
              <span className={cn("mt-1 block text-xs", isOpen ? week.pendingSalary > 0 ? "text-amber-700 dark:text-amber-400" : "text-muted-foreground" : "text-emerald-700 dark:text-emerald-400")}>{isOpen ? week.pendingSalary > 0 ? `Pendiente · ${formatCLP(week.pendingSalary)}` : "Abierta · sin sueldo calculado" : `Pagada · ${formatCLP(week.paidAmount ?? week.pendingSalary)}`}</span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

function WorkerDialog({
  worker,
  overview,
  open,
  onOpenChange,
  onSaved,
}: {
  worker: PayrollWorker | null;
  overview: TreasuryPayrollOverview;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  const formId = useId();
  const isEdit = Boolean(worker);
  const {
    register,
    handleSubmit,
    reset,
    setValue,
    control,
    formState: { errors, isSubmitting },
  } = useForm<TreasuryWorkerInput>({
    resolver: zodResolver(treasuryWorkerSchema) as Resolver<TreasuryWorkerInput>,
    defaultValues: { name: "", commissionRate: 3, routeIds: [] },
    mode: "onSubmit",
    reValidateMode: "onBlur",
  });
  const routeIds = useWatch({ control, name: "routeIds", defaultValue: [] });

  useEffect(() => {
    if (open) {
      reset({
        name: worker?.name ?? "",
        commissionRate: worker?.commissionRate ?? 3,
        routeIds: worker?.routeIds ?? [],
      });
    }
  }, [open, worker, reset]);

  const submit = async (values: TreasuryWorkerInput) => {
    try {
      await request(
        "/api/cuadre-caja/workers",
        worker ? "PUT" : "POST",
        worker ? { ...values, id: worker.id, version: worker.version } : values
      );
      toast.success(worker ? "Trabajador actualizado" : "Trabajador creado");
      onOpenChange(false);
      onSaved();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No fue posible guardar");
    }
  };

  const toggleRoute = (id: number) => {
    setValue(
      "routeIds",
      routeIds.includes(id)
        ? routeIds.filter((routeId) => routeId !== id)
        : [...routeIds, id],
      { shouldValidate: true, shouldDirty: true }
    );
  };

  const nameErrorId = `${formId}-name-error`;
  const rateErrorId = `${formId}-rate-error`;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Editar trabajador" : "Nuevo trabajador"}</DialogTitle>
          <DialogDescription>
            El porcentaje se aplica al total manual que registres para su sueldo semanal. Puedes vincularlo a varias rutas.
          </DialogDescription>
        </DialogHeader>
        <form id={formId} onSubmit={handleSubmit(submit)} className="space-y-5">
          <div className="space-y-2">
            <label htmlFor={`${formId}-name`} className="text-sm font-medium">
              Nombre
            </label>
            <Input
              id={`${formId}-name`}
              autoComplete="name"
              aria-invalid={Boolean(errors.name)}
              aria-describedby={errors.name ? nameErrorId : undefined}
              {...register("name")}
            />
            <FieldError id={nameErrorId} message={errors.name?.message} />
          </div>
          <div className="space-y-2">
            <label htmlFor={`${formId}-rate`} className="text-sm font-medium">
              Porcentaje de sueldo
            </label>
            <Input
              id={`${formId}-rate`}
              type="number"
              min="0"
              max="100"
              step="0.01"
              inputMode="decimal"
              aria-invalid={Boolean(errors.commissionRate)}
              aria-describedby={errors.commissionRate ? rateErrorId : `${formId}-rate-help`}
              {...register("commissionRate", { valueAsNumber: true })}
            />
            <p id={`${formId}-rate-help`} className="text-xs text-muted-foreground">
              Ejemplo: 3 equivale a 3%.
            </p>
            <FieldError id={rateErrorId} message={errors.commissionRate?.message} />
          </div>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Rutas asignadas</legend>
            {overview.routes.length === 0 ? (
              <p className="rounded-lg bg-muted p-3 text-xs text-muted-foreground">
                Aún no hay rutas. Puedes asignarlas más adelante.
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {overview.routes.map((route) => (
                  <label
                    key={route.id}
                    className={cn(
                      "flex min-h-11 items-center gap-2 rounded-lg border px-3 text-sm",
                      routeIds.includes(route.id) && "border-primary bg-primary/5"
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={routeIds.includes(route.id)}
                      onChange={() => toggleRoute(route.id)}
                    />
                    {route.name}
                  </label>
                ))}
              </div>
            )}
          </fieldset>
        </form>
        <DialogFooter>
          <Button type="button" variant="ghost" className="min-h-11" onClick={() => onOpenChange(false)} disabled={isSubmitting}>
            Cancelar
          </Button>
          <Button type="submit" form={formId} className="min-h-11" disabled={isSubmitting}>
            {isSubmitting ? "Guardando…" : "Guardar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CollectionEditor({
  worker,
  weekStart,
  onSaved,
}: {
  worker: PayrollWorker;
  weekStart: string;
  onSaved: () => void;
}) {
  const formId = useId();
  const {
    register,
    handleSubmit,
    reset,
    control,
    formState: { errors, isSubmitting },
  } = useForm<TreasuryPayrollDaysInput>({
    resolver: zodResolver(treasuryPayrollDaysSchema) as Resolver<TreasuryPayrollDaysInput>,
    defaultValues: { days: worker.days },
    mode: "onSubmit",
    reValidateMode: "onBlur",
  });
  const days = useWatch({ control, name: "days", defaultValue: worker.days });

  useEffect(() => {
    reset({ days: worker.days });
  }, [worker, reset]);

  const total = days.reduce((sum, item) => sum + (Number.isFinite(item.amount) ? item.amount : 0), 0);

  const submit = async (values: TreasuryPayrollDaysInput) => {
    try {
      await request("/api/cuadre-caja/payroll", "PUT", {
        workerId: worker.id,
        weekStart,
        days: values.days,
      });
      toast.success(`Recaudos manuales de ${worker.name} guardados`);
      onSaved();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No fue posible guardar el sueldo");
    }
  };

  if (worker.status === "paid") {
    return (
      <div className="mt-4 rounded-xl bg-emerald-500/[0.06] p-3 text-sm text-emerald-700 dark:text-emerald-400">
        Sueldo pagado. La semana quedó bloqueada para proteger el historial.
      </div>
    );
  }

  return (
    <form id={formId} onSubmit={handleSubmit(submit)} className="mt-4">
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        {worker.days.map((day, index) => {
          const error = errors.days?.[index]?.amount?.message;
          const inputId = `${formId}-day-${index}`;
          const errorId = `${inputId}-error`;
          return (
          <label key={day.collectedOn} className="rounded-xl border bg-background p-2">
            <p className="text-xs font-medium text-muted-foreground">{dayLabels[index]}</p>
            <Input
              id={inputId}
              className="mt-1 h-9 px-1 text-center text-xs"
              type="number"
              min="0"
              step="1"
              inputMode="numeric"
              aria-label={`Recaudo manual de ${worker.name} el ${formatDateInChile(day.collectedOn, { weekday: "long", day: "numeric", month: "long" })}`}
              aria-invalid={Boolean(error)}
              aria-describedby={error ? errorId : undefined}
              {...register(`days.${index}.amount`, { valueAsNumber: true })}
            />
            <FieldError id={errorId} message={error} />
          </label>
          );
        })}
      </div>
      <div className="mt-3 flex items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">Este valor es manual e independiente de los recaudos registrados en Cuadre de Caja.</p>
        <Button type="submit" size="sm" className="min-h-10 shrink-0" disabled={isSubmitting}>{isSubmitting ? "Guardando…" : "Guardar sueldo"}</Button>
      </div>
      <output className="mt-2 block text-xs text-muted-foreground">Total manual: <span className="font-mono font-semibold text-foreground">{formatCLP(total)}</span></output>
    </form>
  );
}

function PayDialog({
  worker,
  overview,
  open,
  onOpenChange,
  onPaid,
}: {
  worker: PayrollWorker | null;
  overview: TreasuryPayrollOverview;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPaid: () => void;
}) {
  const [source, setSource] = useState("");
  const [wasOpen, setWasOpen] = useState(open);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Cada vez que el panel pasa de cerrado a abierto, no hay origen preseleccionado.
  if (wasOpen !== open) {
    setWasOpen(open);
    if (open) setSource("");
  }

  const sources = [
    ...overview.accounts.map((item) => ({
      key: `bank_account:${item.id}`,
      label: `${item.name} · ${formatCLP(item.balance)}`,
      available: worker ? item.balance >= worker.salary : false,
    })),
    ...overview.routes.map((item) => ({
      key: `route_cash:${item.id}`,
      label: `Efectivo ${item.name} · ${formatCLP(item.physicalCash)}`,
      available: worker ? item.physicalCash >= worker.salary : false,
    })),
  ];
  const hasPayableSource = sources.some((item) => item.available);

  const pay = async () => {
    if (!worker || !source) return;

    const [sourceType, id] = source.split(":");
    setIsSubmitting(true);
    try {
      await request("/api/cuadre-caja/payroll", "POST", {
        workerId: worker.id,
        weekStart: overview.weekStart,
        sourceType,
        sourceId: Number(id),
      });
      toast.success(`Sueldo de ${worker.name} pagado y descontado`);
      onOpenChange(false);
      onPaid();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No fue posible pagar");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Pagar sueldo</DialogTitle>
          <DialogDescription>
            {worker
              ? `${worker.name}: ${formatCLP(worker.salary)}. El saldo de la fuente elegida se reducirá automáticamente.`
              : ""}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <label htmlFor="pay-source" className="text-sm font-medium">
            Pagar desde
          </label>
          <select
            id="pay-source"
            className="h-10 w-full rounded-lg border bg-background px-3 text-sm"
            value={source}
            onChange={(event) => setSource(event.target.value)}
            aria-describedby="pay-source-help"
          >
            <option value="">Selecciona una cuenta o efectivo</option>
            {sources.map((item) => (
              <option key={item.key} value={item.key} disabled={!item.available}>
                {item.label}{item.available ? "" : " · saldo insuficiente"}
              </option>
            ))}
          </select>
          <p id="pay-source-help" className="text-xs text-muted-foreground">
            Solo se muestran como seleccionables las fuentes con saldo suficiente.
          </p>
          {!hasPayableSource && (
            <p role="alert" className="text-xs text-destructive">
              No hay saldo suficiente en una cuenta ni en efectivo para pagar este sueldo.
            </p>
          )}
        </div>
        <DialogFooter>
          <Button type="button" variant="ghost" className="min-h-11" onClick={() => onOpenChange(false)} disabled={isSubmitting}>
            Cancelar
          </Button>
          <Button type="button" className="min-h-11" disabled={!source || !hasPayableSource || isSubmitting} onClick={pay}>
            {isSubmitting ? "Pagando…" : "Confirmar pago"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function WorkerCard({
  worker,
  overview,
  onEdit,
  onPay,
  onArchive,
  onSaved,
}: {
  worker: PayrollWorker;
  overview: TreasuryPayrollOverview;
  onEdit: (worker: PayrollWorker) => void;
  onPay: (worker: PayrollWorker) => void;
  onArchive: (worker: PayrollWorker) => void;
  onSaved: () => void;
}) {
  const cannotArchive = worker.totalCollected > 0 || worker.status === "paid";

  return (
    <article className="rounded-3xl border bg-card p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-bold">{worker.name}</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            {worker.commissionRate}% · {worker.routeNames.length ? worker.routeNames.join(", ") : "Sin rutas asignadas"}
          </p>
        </div>
        <div className="text-right">
          <p className="text-xs text-muted-foreground">Sueldo</p>
          <p className="font-mono text-lg font-bold">{formatCLP(worker.salary)}</p>
        </div>
      </div>
      <CollectionEditor worker={worker} weekStart={overview.weekStart} onSaved={onSaved} />
      <div className="mt-4 flex flex-wrap gap-2 border-t pt-4">
        <Button type="button" variant="outline" size="sm" className="min-h-10" onClick={() => onEdit(worker)}>
          <FiEdit2 aria-hidden="true" />Editar
        </Button>
        {worker.status === "open" && (
          <Button type="button" size="sm" className="min-h-10" disabled={worker.salary <= 0} onClick={() => onPay(worker)}>
            <FiDollarSign aria-hidden="true" />Pagar sueldo
          </Button>
        )}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="min-h-10"
          title="Solo se archiva sin recaudos ni sueldos"
          disabled={cannotArchive}
          onClick={() => onArchive(worker)}
        >
          <FiArchive aria-hidden="true" />Archivar
        </Button>
        {worker.status === "paid" && (
          <span className="inline-flex min-h-10 items-center gap-1.5 px-2 text-sm font-medium text-emerald-700 dark:text-emerald-400">
            <FiCheckCircle aria-hidden="true" />Pagado
          </span>
        )}
      </div>
    </article>
  );
}

export default function PayrollManager({ overview }: { overview: TreasuryPayrollOverview }) {
  const router = useRouter();
  const [workerDialog, setWorkerDialog] = useState<PayrollWorker | null | "new">(null);
  const [payWorker, setPayWorker] = useState<PayrollWorker | null>(null);
  const [archiveWorker, setArchiveWorker] = useState<PayrollWorker | null>(null);
  const refresh = () => router.refresh();
  const start = formatDateInChile(overview.weekStart, { day: "numeric", month: "short" });
  const end = formatDateInChile(overview.weekEnd, { day: "numeric", month: "short" });
  const totalCollected = overview.workers.reduce((sum, worker) => sum + worker.totalCollected, 0);
  const paidWorkers = overview.workers.filter((worker) => worker.status === "paid").length;

  const archive = async () => {
    if (!archiveWorker) return;

    try {
      await request("/api/cuadre-caja/workers", "DELETE", {
        id: archiveWorker.id,
        version: archiveWorker.version,
      });
      toast.success("Trabajador archivado");
      setArchiveWorker(null);
      refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No fue posible archivar");
    }
  };

  return (
    <div className="space-y-6 pb-24 md:pb-8">
      <section className="relative overflow-hidden rounded-[1.75rem] bg-slate-950 px-5 py-6 text-white shadow-xl shadow-slate-950/10 sm:px-8 sm:py-8">
        <div className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-amber-400/15 blur-3xl" />
        <div className="pointer-events-none absolute bottom-0 left-1/3 h-32 w-80 bg-sky-400/10 blur-3xl" />
        <div className="relative space-y-7">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <Link href="/cuadre-caja" className="inline-flex min-h-10 items-center gap-1 text-sm text-slate-400 hover:text-white"><FiArrowLeft aria-hidden="true" />Cuadre de Caja</Link>
              <div className="mb-3 mt-4 flex flex-wrap items-center gap-2"><span className="rounded-full border border-white/10 bg-white/10 px-3 py-1.5 text-xs font-medium text-slate-200">CLP · Nómina</span><span className="text-xs text-slate-400">{overview.workers.length} trabajador{overview.workers.length === 1 ? "" : "es"}</span></div>
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-slate-400"><FiUsers aria-hidden="true" size={14} />Sueldos semanales</div>
              <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">Semana {start} – {end}</h1>
              <p className="mt-2 max-w-xl text-sm leading-6 text-slate-400">Recaudos manuales, comisión configurada y pago que reduce automáticamente la fuente elegida.</p>
            </div>
            <Button type="button" className="min-h-11 bg-emerald-400 text-slate-950 hover:bg-emerald-300" onClick={() => setWorkerDialog("new")}><FiPlus aria-hidden="true" />Trabajador</Button>
          </div>
          <div className="grid gap-4 lg:grid-cols-[1.3fr_.7fr]">
            <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-5 sm:p-6"><div className="flex items-start justify-between gap-4"><div><p className="text-xs font-medium uppercase tracking-[0.16em] text-slate-400">Compromiso de la semana</p><p className="mt-3 text-sm text-slate-300">Sueldos pendientes por pagar</p></div><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-400/15 text-amber-300"><FiDollarSign aria-hidden="true" size={19} /></span></div><p className="mt-1 font-mono text-3xl font-semibold tracking-tight text-amber-300 sm:text-4xl">{formatCLP(overview.unpaidSalary)}</p><div className="mt-5 grid grid-cols-2 gap-4 border-t border-white/10 pt-4 sm:grid-cols-3"><div><p className="text-xs text-slate-400">Recaudo manual</p><p className="mt-1 font-mono text-sm text-white">{formatCLP(totalCollected)}</p></div><div><p className="text-xs text-slate-400">Comisión promedio</p><p className="mt-1 font-mono text-sm text-white">{totalCollected > 0 ? `${((overview.workers.reduce((sum, worker) => sum + worker.salary, 0) / totalCollected) * 100).toFixed(2)}%` : "—"}</p></div><div className="col-span-2 sm:col-span-1"><p className="text-xs text-slate-400">Pagados</p><p className="mt-1 font-mono text-sm text-emerald-200">{paidWorkers}/{overview.workers.length}</p></div></div></div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-5"><div className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.16em] text-slate-400"><FiUsers aria-hidden="true" size={14} /> Administración</div><div className="mt-5 space-y-4"><div><p className="text-2xl font-semibold text-white">{overview.workers.length}</p><p className="mt-1 text-sm text-slate-400">trabajadores activos</p></div><div className="border-t border-white/10 pt-3"><p className="text-sm text-slate-400">Asignaciones por trabajador</p><p className="mt-1 text-sm font-medium text-white">Cada uno puede tener varias rutas</p></div></div></div>
          </div>
        </div>
      </section>

      <WeekNavigation weeks={overview.weeks} selectedWeekStart={overview.weekStart} />

      {overview.workers.length === 0 ? (
        <section className="rounded-3xl border border-dashed bg-muted/30 p-6 text-center">
          <FiUsers aria-hidden="true" className="mx-auto text-muted-foreground" size={24} />
          <h2 className="mt-3 font-semibold">Crea tu primer trabajador</h2>
          <p className="mt-1 text-sm text-muted-foreground">Define su porcentaje y las rutas que administra.</p>
        </section>
      ) : (
        <section className="space-y-4" aria-label="Trabajadores activos">
          {overview.workers.map((worker) => (
            <WorkerCard
              key={worker.id}
              worker={worker}
              overview={overview}
              onEdit={setWorkerDialog}
              onPay={setPayWorker}
              onArchive={setArchiveWorker}
              onSaved={refresh}
            />
          ))}
        </section>
      )}

      <WorkerDialog
        worker={workerDialog === "new" ? null : workerDialog}
        overview={overview}
        open={workerDialog !== null}
        onOpenChange={(open) => !open && setWorkerDialog(null)}
        onSaved={refresh}
      />
      <PayDialog
        worker={payWorker}
        overview={overview}
        open={Boolean(payWorker)}
        onOpenChange={(open) => !open && setPayWorker(null)}
        onPaid={() => { router.push("/cuadre-caja/sueldos"); router.refresh(); }}
      />
      <Dialog open={Boolean(archiveWorker)} onOpenChange={(open) => !open && setArchiveWorker(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>¿Archivar trabajador?</DialogTitle>
            <DialogDescription>Solo se permite si no tiene recaudos ni sueldos registrados. No se borra historial.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setArchiveWorker(null)}>Cancelar</Button>
            <Button type="button" variant="destructive" onClick={archive}>Archivar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
