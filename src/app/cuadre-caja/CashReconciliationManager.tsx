"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import {
  FiActivity,
  FiAlertTriangle,
  FiArchive,
  FiArrowDownRight,
  FiArrowUpRight,
  FiCreditCard,
  FiDollarSign,
  FiEdit2,
  FiLink,
  FiPlus,
  FiRefreshCw,
} from "react-icons/fi";
import { formatCLP } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  treasuryBankAccountSchema,
  treasuryRouteSchema,
  type TreasuryBankAccountInput,
  type TreasuryRouteInput,
} from "@/lib/schemas";
import type {
  CashReconciliationOverview,
  TreasuryBankAccount,
  TreasuryRoute,
} from "@/lib/finance/cash-reconciliation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import TreasuryActivityPanel from "./TreasuryActivityPanel";
import DailyReconciliationPanel from "./DailyReconciliationPanel";

type Props = { overview: CashReconciliationOverview };

type ArchiveTarget =
  | { kind: "account"; item: TreasuryBankAccount }
  | { kind: "route"; item: TreasuryRoute };

function formatUpdatedAt(value: string | null): string {
  if (!value) return "Aún sin movimientos";
  return new Intl.DateTimeFormat("es-CL", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

async function request(url: string, method: "POST" | "PUT" | "DELETE", body: unknown): Promise<void> {
  const response = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (response.ok) return;
  const payload = await response.json().catch(() => null);
  throw new Error(typeof payload?.error === "string" ? payload.error : "No fue posible guardar el cambio");
}

function FieldError({ message }: { message?: string }) {
  return message ? <p role="alert" className="text-xs text-destructive">{message}</p> : null;
}

function AccountDialog({
  item,
  open,
  onOpenChange,
  onSaved,
}: {
  item: TreasuryBankAccount | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  const isEdit = Boolean(item);
  const formId = useId();
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm<TreasuryBankAccountInput>({
    resolver: zodResolver(treasuryBankAccountSchema) as Resolver<TreasuryBankAccountInput>,
    defaultValues: { name: "", balance: 0 },
    mode: "onSubmit",
    reValidateMode: "onBlur",
  });

  useEffect(() => {
    if (open) reset({ name: item?.name ?? "", balance: item?.balance ?? 0 });
  }, [item, open, reset]);

  const submit = async (values: TreasuryBankAccountInput) => {
    try {
      await request("/api/cuadre-caja/accounts", item ? "PUT" : "POST", item ? { ...values, id: item.id, version: item.version } : values);
      toast.success(isEdit ? "Cuenta actualizada" : "Cuenta creada");
      onOpenChange(false);
      onSaved();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No fue posible guardar la cuenta");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Actualizar cuenta" : "Nueva cuenta bancaria"}</DialogTitle>
          <DialogDescription>Ingresa el saldo actual en pesos chilenos. El cambio quedará registrado en el historial.</DialogDescription>
        </DialogHeader>
        <form id={formId} onSubmit={handleSubmit(submit)} className="space-y-5">
          <div className="space-y-2">
            <label htmlFor={`${formId}-name`} className="text-sm font-medium">Nombre de la cuenta</label>
            <Input id={`${formId}-name`} placeholder="Ej. Cuenta Corriente" autoComplete="off" {...register("name")} aria-invalid={Boolean(errors.name)} />
            <FieldError message={errors.name?.message} />
          </div>
          <div className="space-y-2">
            <label htmlFor={`${formId}-balance`} className="text-sm font-medium">Saldo actual</label>
            <Input id={`${formId}-balance`} type="number" min="0" step="1" inputMode="numeric" {...register("balance", { valueAsNumber: true })} aria-invalid={Boolean(errors.balance)} />
            <FieldError message={errors.balance?.message} />
          </div>
        </form>
        <DialogFooter>
          <Button type="button" variant="ghost" className="min-h-11" onClick={() => onOpenChange(false)} disabled={isSubmitting}>Cancelar</Button>
          <Button type="submit" form={formId} className="min-h-11" disabled={isSubmitting}>{isSubmitting ? "Guardando…" : isEdit ? "Guardar saldo" : "Crear cuenta"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RouteDialog({
  item,
  open,
  onOpenChange,
  onSaved,
}: {
  item: TreasuryRoute | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  const isEdit = Boolean(item);
  const formId = useId();
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm<TreasuryRouteInput>({
    resolver: zodResolver(treasuryRouteSchema) as Resolver<TreasuryRouteInput>,
    defaultValues: { name: "", systemCash: 0, physicalCash: 0, myMoneyStoreId: null, myMoneyScale: 1 },
    mode: "onSubmit",
    reValidateMode: "onBlur",
  });

  useEffect(() => {
    if (open) reset({ name: item?.name ?? "", systemCash: item?.systemCash ?? 0, physicalCash: item?.physicalCash ?? 0, myMoneyStoreId: item?.myMoneyStoreId ?? null, myMoneyScale: item?.myMoneyScale ?? 1 });
  }, [item, open, reset]);

  const submit = async (values: TreasuryRouteInput) => {
    try {
      await request("/api/cuadre-caja/routes", item ? "PUT" : "POST", item ? { ...values, id: item.id, version: item.version } : values);
      toast.success(isEdit ? "Ruta actualizada" : "Ruta creada");
      onOpenChange(false);
      onSaved();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No fue posible guardar la ruta");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Actualizar ruta" : "Nueva ruta"}</DialogTitle>
          <DialogDescription>La caja sistema es la posición de la ruta y puede ser negativa; el efectivo disponible no.</DialogDescription>
        </DialogHeader>
        <form id={formId} onSubmit={handleSubmit(submit)} className="space-y-5">
          <div className="space-y-2">
            <label htmlFor={`${formId}-name`} className="text-sm font-medium">Nombre de la ruta</label>
            <Input id={`${formId}-name`} placeholder="Ej. Kiara" autoComplete="off" {...register("name")} aria-invalid={Boolean(errors.name)} />
            <FieldError message={errors.name?.message} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <label htmlFor={`${formId}-system`} className="text-sm font-medium">Caja sistema</label>
              <Input id={`${formId}-system`} type="number" step="1" inputMode="numeric" {...register("systemCash", { valueAsNumber: true })} aria-invalid={Boolean(errors.systemCash)} />
              <FieldError message={errors.systemCash?.message} />
            </div>
            <div className="space-y-2">
              <label htmlFor={`${formId}-physical`} className="text-sm font-medium">Efectivo disponible</label>
              <Input id={`${formId}-physical`} type="number" min="0" step="1" inputMode="numeric" {...register("physicalCash", { valueAsNumber: true })} aria-invalid={Boolean(errors.physicalCash)} />
              <FieldError message={errors.physicalCash?.message} />
            </div>
          </div>
          <div className="space-y-3 rounded-xl border border-sky-500/20 bg-sky-500/[0.04] p-3">
            <label htmlFor={`${formId}-my-money`} className="text-sm font-medium">ID de ruta en my-money-app <span className="text-muted-foreground">(opcional)</span></label>
            <Input id={`${formId}-my-money`} type="number" min="1" step="1" inputMode="numeric" placeholder="Ej. 12" {...register("myMoneyStoreId", { setValueAs: (value) => value === "" ? null : Number(value) })} aria-invalid={Boolean(errors.myMoneyStoreId)} />
            <div className="space-y-2"><label htmlFor={`${formId}-my-money-scale`} className="text-sm font-medium">Formato de Caja Sistema</label><select id={`${formId}-my-money-scale`} className="h-10 w-full rounded-lg border bg-background px-3 text-sm" {...register("myMoneyScale", { valueAsNumber: true })} aria-invalid={Boolean(errors.myMoneyScale)}><option value={1}>Pesos CLP · valor × 1</option><option value={1000}>Miles de CLP · valor × 1.000</option></select><FieldError message={errors.myMoneyScale?.message} /></div>
            <p className="text-xs text-muted-foreground">Al vincularlo, Caja Sistema se actualiza automáticamente al abrir este módulo. Para valores como 852 que representan $852.000, elige “Miles de CLP”. No cambia efectivo ni cuentas.</p>
            <FieldError message={errors.myMoneyStoreId?.message} />
          </div>
        </form>
        <DialogFooter>
          <Button type="button" variant="ghost" className="min-h-11" onClick={() => onOpenChange(false)} disabled={isSubmitting}>Cancelar</Button>
          <Button type="submit" form={formId} className="min-h-11" disabled={isSubmitting}>{isSubmitting ? "Guardando…" : isEdit ? "Guardar ruta" : "Crear ruta"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ArchiveDialog({ target, onOpenChange, onArchived }: { target: ArchiveTarget | null; onOpenChange: (open: boolean) => void; onArchived: () => void }) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const archive = async () => {
    if (!target) return;
    setIsSubmitting(true);
    try {
      await request(`/api/cuadre-caja/${target.kind === "account" ? "accounts" : "routes"}`, "DELETE", { id: target.item.id, version: target.item.version });
      toast.success(`${target.kind === "account" ? "Cuenta" : "Ruta"} archivada`);
      onOpenChange(false);
      onArchived();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No fue posible archivar");
    } finally {
      setIsSubmitting(false);
    }
  };
  return (
    <Dialog open={Boolean(target)} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>¿Archivar {target?.kind === "account" ? "cuenta" : "ruta"}?</DialogTitle>
          <DialogDescription>{target?.item.name} desaparecerá de la lista, pero su historial quedará guardado. Esta acción solo está disponible cuando todos sus saldos son cero.</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="ghost" className="min-h-11" onClick={() => onOpenChange(false)} disabled={isSubmitting}>Cancelar</Button>
          <Button type="button" variant="destructive" className="min-h-11" onClick={archive} disabled={isSubmitting}>{isSubmitting ? "Archivando…" : "Archivar"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function AmountTile({ label, value, tone = "default", icon }: { label: string; value: number; tone?: "default" | "emerald" | "blue" | "rose"; icon: ReactNode }) {
  const tones = {
    default: "border-white/10 bg-white/[0.06]",
    emerald: "border-emerald-300/20 bg-emerald-300/10",
    blue: "border-sky-300/20 bg-sky-300/10",
    rose: "border-rose-300/20 bg-rose-300/10",
  };
  return <article className={cn("rounded-2xl border p-4", tones[tone])}><div className="flex items-center justify-between gap-3"><p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-400">{label}</p><span className="text-slate-300">{icon}</span></div><p className="mt-3 font-mono text-xl font-bold tracking-tight text-white sm:text-2xl">{formatCLP(value)}</p></article>;
}

const AUTO_SYNC_MIN_INTERVAL_MS = 60_000;

export default function CashReconciliationManager({ overview }: Props) {
  const router = useRouter();
  const [accountDialog, setAccountDialog] = useState<TreasuryBankAccount | null | "new">(null);
  const [routeDialog, setRouteDialog] = useState<TreasuryRoute | null | "new">(null);
  const [archiveTarget, setArchiveTarget] = useState<ArchiveTarget | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const deficit = overview.differenceAgainstSystem < 0;
  const netDeficit = overview.netLendable < 0;
  const refresh = () => router.refresh();
  const autoSyncStarted = useRef(false);
  const { status: syncStatus, lastAttemptAt: lastSyncAttemptAt } = overview.systemSync;

  // La página se muestra con el último valor guardado; aquí se consulta
  // my-money-app en segundo plano (máximo una vez por minuto) y se refresca.
  useEffect(() => {
    if (autoSyncStarted.current || syncStatus === "not_configured") return;
    const lastAttempt = lastSyncAttemptAt ? new Date(lastSyncAttemptAt).getTime() : 0;
    if (Date.now() - lastAttempt < AUTO_SYNC_MIN_INTERVAL_MS) return;
    autoSyncStarted.current = true;
    // Sincronización única con un sistema externo (my-money-app); el indicador debe encenderse al iniciarla.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIsSyncing(true);
    fetch("/api/cuadre-caja/sincronizar-sistema", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" })
      .catch(() => null)
      .finally(() => {
        setIsSyncing(false);
        router.refresh();
      });
  }, [syncStatus, lastSyncAttemptAt, router]);

  const syncSystemCash = async () => {
    setIsSyncing(true);
    try {
      await request("/api/cuadre-caja/sincronizar-sistema", "POST", {});
      toast.success("Caja Sistema sincronizada desde my-money-app");
      refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No fue posible sincronizar Caja Sistema");
    } finally {
      setIsSyncing(false);
    }
  };

  return (
    <div className="space-y-6 pb-24 md:pb-8">
      <section className="relative overflow-hidden rounded-[1.75rem] bg-slate-950 px-5 py-6 text-white shadow-xl shadow-slate-950/10 sm:px-8 sm:py-8">
        <div className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-emerald-400/15 blur-3xl" />
        <div className="pointer-events-none absolute bottom-0 left-1/3 h-32 w-80 bg-sky-400/10 blur-3xl" />
        <div className="relative space-y-7">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <div className="mb-3 flex flex-wrap items-center gap-2"><span className="rounded-full border border-white/10 bg-white/10 px-3 py-1.5 text-xs font-medium text-slate-200">CLP · Tesorería</span><span className="text-xs text-slate-400">Disponible para prestar</span></div>
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-slate-400"><FiActivity aria-hidden="true" size={14} />Control de capital real</div>
              <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">Cuadre de Caja</h1>
              <p className="mt-2 max-w-xl text-sm leading-6 text-slate-400">Efectivo y bancos disponibles hoy, separados del flujo personal de Caja Chile.</p>
            </div>
            <div className="flex flex-wrap gap-2"><Link href="/cuadre-caja/sueldos" className="inline-flex min-h-11 items-center rounded-lg border border-white/15 bg-white/5 px-3 text-sm font-medium text-white hover:bg-white/10">Sueldos</Link><Button type="button" variant="outline" className="min-h-11 border-white/15 bg-white/5 text-white hover:bg-white/10 hover:text-white" onClick={syncSystemCash} disabled={isSyncing || overview.systemSync.status === "not_configured"}><FiRefreshCw aria-hidden="true" className={isSyncing ? "animate-spin" : ""} />{isSyncing ? "Sincronizando…" : "Sincronizar"}</Button><Button type="button" variant="outline" className="min-h-11 border-white/15 bg-white/5 text-white hover:bg-white/10 hover:text-white" onClick={refresh}><FiRefreshCw aria-hidden="true" />Actualizar</Button></div>
          </div>
          <div className="grid gap-4 lg:grid-cols-[1.3fr_.7fr]">
            <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-5 sm:p-6">
              <div className="flex items-start justify-between gap-4"><div><p className="text-xs font-medium uppercase tracking-[0.16em] text-slate-400">Liquidez neta</p><p className="mt-3 text-sm text-slate-300">Disponible para prestar</p></div><span className={cn("flex h-10 w-10 items-center justify-center rounded-xl", netDeficit ? "bg-rose-400/15 text-rose-300" : "bg-emerald-400/15 text-emerald-300")}><FiDollarSign aria-hidden="true" size={19} /></span></div>
              <p className={cn("mt-1 font-mono text-3xl font-semibold tracking-tight sm:text-4xl", netDeficit ? "text-rose-300" : "text-emerald-300")}>{formatCLP(overview.netLendable)}</p>
              <div className="mt-5 grid grid-cols-2 gap-4 border-t border-white/10 pt-4 sm:grid-cols-3"><div><p className="text-xs text-slate-400">Disponible bruto</p><p className="mt-1 font-mono text-sm text-white">{formatCLP(overview.immediatelyLendable)}</p></div><div><p className="text-xs text-slate-400">Sueldos pendientes</p><p className="mt-1 font-mono text-sm text-rose-200">{formatCLP(overview.unpaidPayroll)}</p></div><div className="col-span-2 sm:col-span-1"><p className="text-xs text-slate-400">Contra sistema</p><p className={cn("mt-1 font-mono text-sm", deficit ? "text-rose-200" : "text-emerald-200")}>{overview.differenceAgainstSystem > 0 ? "+" : ""}{formatCLP(overview.differenceAgainstSystem)}</p></div></div>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-5"><div className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.16em] text-slate-400"><FiCreditCard aria-hidden="true" size={14} /> Composición disponible</div><div className="mt-5 space-y-4"><div><p className="text-2xl font-semibold text-white">{formatCLP(overview.bankBalance + overview.physicalCash)}</p><p className="mt-1 text-sm text-slate-400">cuentas + efectivo</p></div><div className="border-t border-white/10 pt-3"><p className="text-sm text-slate-400">Último movimiento</p><p className="mt-1 text-sm font-medium text-white">{formatUpdatedAt(overview.lastUpdatedAt)}</p></div></div></div>
          </div>
          <div className="grid gap-3 sm:grid-cols-3"><AmountTile label="En cuentas" value={overview.bankBalance} tone="emerald" icon={<FiCreditCard aria-hidden="true" size={18} />} /><AmountTile label="Efectivo disponible" value={overview.physicalCash} tone="emerald" icon={<FiDollarSign aria-hidden="true" size={18} />} /><AmountTile label="Caja sistema" value={overview.systemCash} tone="blue" icon={<FiActivity aria-hidden="true" size={18} />} /></div>
        </div>
      </section>

      {overview.unpaidPayroll > 0 && <Link href="/cuadre-caja/sueldos" className="flex flex-col gap-3 rounded-2xl border border-amber-500/25 bg-amber-500/[0.06] px-4 py-3 transition-colors hover:bg-amber-500/[0.1] sm:flex-row sm:items-center sm:justify-between"><span><span className="block text-sm font-semibold text-amber-800 dark:text-amber-300">Hay sueldos pendientes por pagar</span><span className="mt-1 block text-xs text-muted-foreground">La obligación se conserva por semana hasta confirmar el pago.</span></span><span className="inline-flex min-h-10 items-center justify-center rounded-lg bg-amber-500 px-3 text-sm font-semibold text-white">Ver y pagar · {formatCLP(overview.unpaidPayroll)}</span></Link>}

      <section className={cn("rounded-2xl border p-4 sm:p-5", overview.systemSync.status === "configured" ? "border-sky-500/25 bg-sky-500/[0.05]" : overview.systemSync.status === "error" ? "border-rose-500/25 bg-rose-500/[0.05]" : "border-amber-500/25 bg-amber-500/[0.05]")} aria-label="Sincronización de Caja Sistema">
        <div className="flex items-start gap-3"><span className={cn("flex size-10 shrink-0 items-center justify-center rounded-xl", overview.systemSync.status === "configured" ? "bg-sky-500/10 text-sky-700 dark:text-sky-400" : overview.systemSync.status === "error" ? "bg-rose-500/10 text-rose-700 dark:text-rose-400" : "bg-amber-500/10 text-amber-700 dark:text-amber-400")}><FiLink aria-hidden="true" size={18} /></span><div><p className="font-semibold">{overview.systemSync.status === "configured" ? `Caja Sistema sincronizada · ${overview.systemSync.syncedRoutes} ruta${overview.systemSync.syncedRoutes === 1 ? "" : "s"}` : overview.systemSync.status === "error" ? "Sincronización pendiente" : "my-money-app sin configurar"}</p><p className="mt-1 text-sm leading-5 text-muted-foreground">{overview.systemSync.status === "configured" && overview.systemSync.lastSuccessAt ? `Última consulta: ${formatUpdatedAt(overview.systemSync.lastSuccessAt)}. ` : ""}{isSyncing ? "Consultando my-money-app…" : overview.systemSync.message ?? "La Caja Sistema se actualiza al abrir este módulo."}</p></div></div>
      </section>

      <section className={cn("rounded-2xl border p-4 sm:p-5", deficit ? "border-rose-500/25 bg-rose-500/[0.05]" : "border-emerald-500/25 bg-emerald-500/[0.05]")} aria-label="Diferencia contra sistema">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div className="flex items-start gap-3"><span className={cn("flex size-10 shrink-0 items-center justify-center rounded-xl border", deficit ? "border-rose-500/25 bg-rose-500/10 text-rose-600 dark:text-rose-400" : "border-emerald-500/25 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400")}><FiAlertTriangle aria-hidden="true" size={18} /></span><div><p className="font-semibold">{deficit ? "Monto pendiente de conciliar" : overview.differenceAgainstSystem > 0 ? "Saldo a favor" : "Cuadre completo"}</p><p className="mt-1 text-sm leading-5 text-muted-foreground">{deficit ? "Diferencia entre el capital real disponible y lo que las rutas deberían tener en sistema." : overview.differenceAgainstSystem > 0 ? "Tienes más capital real que el registrado en las rutas." : "El disponible real coincide con las cajas registradas en sistema."}</p></div></div><p className={cn("shrink-0 font-mono text-xl font-bold", deficit ? "text-rose-600 dark:text-rose-400" : "text-emerald-600 dark:text-emerald-400")}>{overview.differenceAgainstSystem > 0 ? "+" : ""}{formatCLP(overview.differenceAgainstSystem)}</p></div>
      </section>

      <TreasuryActivityPanel overview={overview} />

      <DailyReconciliationPanel overview={overview} />

      <div className="grid gap-6 xl:grid-cols-2">
        <section aria-labelledby="accounts-title" className="rounded-3xl border bg-card p-5 shadow-sm sm:p-6">
          <div className="flex items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">Disponible bancario</p><h2 id="accounts-title" className="mt-1 text-lg font-bold">Cuentas</h2></div><Button type="button" size="sm" className="min-h-10" onClick={() => setAccountDialog("new")}><FiPlus aria-hidden="true" />Nueva cuenta</Button></div>
          {overview.accounts.length === 0 ? <div className="mt-6 rounded-2xl border border-dashed bg-muted/30 p-5 text-sm text-muted-foreground"><FiCreditCard aria-hidden="true" className="mb-2" size={19} />Aún no tienes cuentas. Crea la primera y registra su saldo actual.</div> : <ul className="mt-5 space-y-3">{overview.accounts.map((account) => <li key={account.id} className="rounded-2xl border bg-background p-4"><div className="flex items-start justify-between gap-3"><div><p className="font-semibold">{account.name}</p><p className="mt-1 text-xs text-muted-foreground">Actualizada {formatUpdatedAt(account.updatedAt)}</p></div><p className="font-mono text-lg font-bold text-emerald-600 dark:text-emerald-400">{formatCLP(account.balance)}</p></div><div className="mt-4 flex gap-2"><Button type="button" variant="outline" size="sm" className="min-h-10 flex-1" onClick={() => setAccountDialog(account)}><FiEdit2 aria-hidden="true" />Editar</Button><Button type="button" variant="ghost" size="sm" className="min-h-10" aria-label={`Archivar ${account.name}`} title={account.balance === 0 ? "Archivar cuenta" : "Primero deja el saldo en cero"} disabled={account.balance !== 0} onClick={() => setArchiveTarget({ kind: "account", item: account })}><FiArchive aria-hidden="true" /></Button></div></li>)}</ul>}
        </section>

        <section aria-labelledby="routes-title" className="rounded-3xl border bg-card p-5 shadow-sm sm:p-6">
          <div className="flex items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">Capital administrado</p><h2 id="routes-title" className="mt-1 text-lg font-bold">Rutas</h2></div><Button type="button" size="sm" className="min-h-10" onClick={() => setRouteDialog("new")}><FiPlus aria-hidden="true" />Nueva ruta</Button></div>
          {overview.routes.length === 0 ? <div className="mt-6 rounded-2xl border border-dashed bg-muted/30 p-5 text-sm text-muted-foreground"><FiActivity aria-hidden="true" className="mb-2" size={19} />Aún no tienes rutas. Crea la primera con su caja sistema y efectivo disponible.</div> : <ul className="mt-5 space-y-3">{overview.routes.map((route) => { const difference = route.physicalCash - route.systemCash; const canArchive = route.systemCash === 0 && route.physicalCash === 0; return <li key={route.id} className="rounded-2xl border bg-background p-4"><div className="flex items-start justify-between gap-3"><div><p className="font-semibold">{route.name}</p><p className="mt-1 text-xs text-muted-foreground">{route.myMoneyStoreId ? `my-money-app · ID ${route.myMoneyStoreId} · ${route.myMoneyScale === 1000 ? "miles × 1.000" : "pesos × 1"}` : "Sin vínculo con my-money-app"} · Actualizada {formatUpdatedAt(route.updatedAt)}</p></div><span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold", difference < 0 ? "bg-rose-500/10 text-rose-700 dark:text-rose-400" : difference > 0 ? "bg-sky-500/10 text-sky-700 dark:text-sky-400" : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400")}>{difference < 0 ? <FiArrowDownRight aria-hidden="true" /> : <FiArrowUpRight aria-hidden="true" />}{formatCLP(Math.abs(difference))}</span></div><div className="mt-4 grid grid-cols-2 gap-3"><div className="rounded-xl bg-sky-500/[0.06] p-3"><p className="text-xs font-medium text-muted-foreground">Caja sistema</p><p className="mt-1 font-mono text-sm font-semibold">{formatCLP(route.systemCash)}</p></div><div className="rounded-xl bg-emerald-500/[0.06] p-3"><p className="text-xs font-medium text-muted-foreground">Efectivo disponible</p><p className="mt-1 font-mono text-sm font-semibold">{formatCLP(route.physicalCash)}</p></div></div><div className="mt-4 flex gap-2"><Button type="button" variant="outline" size="sm" className="min-h-10 flex-1" onClick={() => setRouteDialog(route)}><FiEdit2 aria-hidden="true" />Editar</Button><Button type="button" variant="ghost" size="sm" className="min-h-10" aria-label={`Archivar ${route.name}`} title={canArchive ? "Archivar ruta" : "Primero deja ambos saldos en cero"} disabled={!canArchive} onClick={() => setArchiveTarget({ kind: "route", item: route })}><FiArchive aria-hidden="true" /></Button></div></li>; })}</ul>}
        </section>
      </div>

      <p className="text-center text-xs text-muted-foreground">Última actualización general: {formatUpdatedAt(overview.lastUpdatedAt)}. Cada cambio conserva su historial de saldo.</p>

      <AccountDialog item={accountDialog === "new" ? null : accountDialog} open={accountDialog !== null} onOpenChange={(open) => !open && setAccountDialog(null)} onSaved={refresh} />
      <RouteDialog item={routeDialog === "new" ? null : routeDialog} open={routeDialog !== null} onOpenChange={(open) => !open && setRouteDialog(null)} onSaved={refresh} />
      <ArchiveDialog target={archiveTarget} onOpenChange={(open) => !open && setArchiveTarget(null)} onArchived={refresh} />
    </div>
  );
}
