"use client";

import { useState, useEffect } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { loanEntrySchema, busetaSchema, portafolioSchema, type LoanEntryInput, type BusetaInput, type PortafolioInput } from "@/lib/schemas";
import type { LoanPersonOption } from "@/lib/loans/types";
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerFooter,
} from "@/components/ui/drawer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import {
  CAJA_COLOMBIA_CATEGORIES,
  CAJA_COLOMBIA_WALLETS,
} from "@/lib/finance/caja-colombia-taxonomy";
import {
  FiDollarSign,
  FiGlobe,
  FiUsers,
  FiTruck,
  FiTrendingUp,
  FiChevronLeft,
} from "react-icons/fi";

// ---------------------------------------------------------------------------
// Module definitions
// ---------------------------------------------------------------------------

type ModuleId = "caja-chile" | "caja-colombia" | "prestamos" | "busetas" | "portafolio";

const MODULES: { id: ModuleId; label: string; sublabel: string; icon: React.ReactNode; color: string }[] = [
  {
    id: "caja-chile",
    label: "Caja Chile",
    sublabel: "Ingresos y gastos CLP",
    icon: <FiDollarSign size={20} />,
    color: "text-blue-400 bg-blue-500/10",
  },
  {
    id: "caja-colombia",
    label: "Caja Colombia",
    sublabel: "Ingresos y gastos COP",
    icon: <FiGlobe size={20} />,
    color: "text-emerald-400 bg-emerald-500/10",
  },
  {
    id: "prestamos",
    label: "Préstamos",
    sublabel: "Registrar préstamo o abono",
    icon: <FiUsers size={20} />,
    color: "text-amber-400 bg-amber-500/10",
  },
  {
    id: "busetas",
    label: "Busetas",
    sublabel: "Registrar viaje del día",
    icon: <FiTruck size={20} />,
    color: "text-indigo-400 bg-indigo-500/10",
  },
  {
    id: "portafolio",
    label: "Portafolio",
    sublabel: "Registrar operación en USD",
    icon: <FiTrendingUp size={20} />,
    color: "text-violet-400 bg-violet-500/10",
  },
];

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Schemas
// ---------------------------------------------------------------------------

const cajaColombiaFormSchema = z.object({
  fecha: z.string().min(1, "Requerido"),
  movementKind: z.enum(["income", "expense"]),
  categorySlug: z.enum([
    "loan-payment-received",
    "remittance-received",
    "other-income",
    "loan-disbursed",
    "remittance-sent",
    "personal-expense",
    "work-expense",
    "cash-adjustment-out",
    "other-expense",
  ]),
  walletSlug: z.enum(["bank", "cash"]),
  descripcion: z.string().min(1, "Descripción requerida").max(200),
  monto: z.number().positive("Debe ser mayor a 0"),
});

type CajaColombiaFormValues = z.infer<typeof cajaColombiaFormSchema>;

function todayDDMMYYYY(): string {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
}

/** DD/MM/YYYY → YYYY-MM-DD (para input type="date") */
function toInputDate(ddmmyyyy: string): string {
  const [dd, mm, yyyy] = ddmmyyyy.split("/");
  if (!dd || !mm || !yyyy) return "";
  return `${yyyy}-${mm}-${dd}`;
}

/** YYYY-MM-DD → DD/MM/YYYY (para guardar en sheet) */
function fromInputDate(yyyymmdd: string): string {
  const [yyyy, mm, dd] = yyyymmdd.split("-");
  if (!dd || !mm || !yyyy) return "";
  return `${dd}/${mm}/${yyyy}`;
}

// ---------------------------------------------------------------------------
// Caja Colombia form
// ---------------------------------------------------------------------------

function CajaColombiaForm({
  onSubmit,
  isSubmitting,
}: {
  onSubmit: (data: CajaColombiaFormValues) => Promise<void>;
  isSubmitting: boolean;
}) {
  const { register, handleSubmit, setValue, control, formState: { errors } } =
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    useForm<CajaColombiaFormValues>({ resolver: zodResolver(cajaColombiaFormSchema) as any, defaultValues: { fecha: todayDDMMYYYY(), movementKind: "expense", categorySlug: "other-expense", walletSlug: "bank", descripcion: "" } });

  const movementKind = useWatch({ control, name: "movementKind", defaultValue: "expense" });
  const categorySlug = useWatch({ control, name: "categorySlug", defaultValue: "other-expense" });
  const walletSlug = useWatch({ control, name: "walletSlug", defaultValue: "bank" });
  const fechaVal = useWatch({ control, name: "fecha", defaultValue: todayDDMMYYYY() });
  const categories = CAJA_COLOMBIA_CATEGORIES.filter((category) => category.kind === movementKind);

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      <div className="space-y-1">
        <label className="text-sm font-medium">Fecha</label>
        <Input
          type="date"
          value={toInputDate(fechaVal)}
          onChange={(e) => setValue("fecha", fromInputDate(e.target.value), { shouldValidate: true })}
        />
        {errors.fecha && <p className="text-xs text-rose-400">{errors.fecha.message}</p>}
      </div>

      <div className="space-y-1">
        <label className="text-sm font-medium">Tipo</label>
        <div className="flex rounded-md border border-input overflow-hidden">
          {(["income", "expense"] as const).map((kind, i) => (
            <button key={kind} type="button"
              onClick={() => {
                setValue("movementKind", kind, { shouldValidate: true });
                setValue("categorySlug", kind === "income" ? "other-income" : "other-expense", { shouldValidate: true });
              }}
              className={cn("flex-1 h-8 px-1 text-xs font-medium transition-colors",
                i > 0 && "border-l border-input",
                movementKind === kind ? "bg-primary text-primary-foreground" : "bg-transparent hover:bg-muted"
              )}
            >{kind === "income" ? "Ingreso" : "Egreso"}</button>
          ))}
        </div>
        {errors.movementKind && <p className="text-xs text-rose-400">{errors.movementKind.message}</p>}
      </div>

      <div className="space-y-1">
        <label className="text-sm font-medium">Categoría</label>
        <select
          className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
          value={categorySlug}
          onChange={(event) => setValue("categorySlug", event.target.value as CajaColombiaFormValues["categorySlug"], { shouldValidate: true })}
        >
          {categories.map((category) => <option key={category.slug} value={category.slug}>{category.name}</option>)}
        </select>
        {errors.categorySlug && <p className="text-xs text-rose-400">{errors.categorySlug.message}</p>}
      </div>

      <div className="space-y-1">
        <label className="text-sm font-medium">¿Dónde está el dinero?</label>
        <div className="grid grid-cols-2 gap-2">
          {CAJA_COLOMBIA_WALLETS.map((wallet) => (
            <button
              key={wallet.slug}
              type="button"
              onClick={() => setValue("walletSlug", wallet.slug, { shouldValidate: true })}
              className={cn("min-h-11 rounded-lg border px-3 text-left text-sm transition-colors", walletSlug === wallet.slug ? "border-primary bg-primary/10 text-primary" : "border-input hover:bg-muted")}
            >
              <span className="block font-medium">{wallet.label}</span>
              <span className="block text-xs text-muted-foreground">{wallet.detail}</span>
            </button>
          ))}
        </div>
        {errors.walletSlug && <p className="text-xs text-rose-400">{errors.walletSlug.message}</p>}
      </div>

      <div className="space-y-1">
        <label className="text-sm font-medium">Descripción</label>
        <Input placeholder="Ej: Mercado" {...register("descripcion")} />
        {errors.descripcion && <p className="text-xs text-rose-400">{errors.descripcion.message}</p>}
      </div>

      <div className="space-y-1">
        <label className="text-sm font-medium">Monto (COP $)</label>
        <Input
          type="number"
          inputMode="numeric"
          min="1"
          step="1"
          placeholder="0"
          {...register("monto", { valueAsNumber: true })}
        />
        {errors.monto && <p className="text-xs text-rose-400">{errors.monto.message}</p>}
      </div>

      <Button type="submit" disabled={isSubmitting} className="w-full">
        {isSubmitting ? "Guardando..." : "Agregar transacción"}
      </Button>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Prestamo form
// ---------------------------------------------------------------------------

function PrestamoForm({
  onSubmit,
  isSubmitting,
}: {
  onSubmit: (data: LoanEntryInput) => Promise<void>;
  isSubmitting: boolean;
}) {
  const [people, setPeople] = useState<LoanPersonOption[]>([]);
  const { register, handleSubmit, setValue, control, formState: { errors } } =
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    useForm<LoanEntryInput>({ resolver: zodResolver(loanEntrySchema) as any, defaultValues: { fecha: todayDDMMYYYY(), personId: undefined, persona: "", direction: "receivable", entryType: "loan", monto: 0, observaciones: "" } });

  useEffect(() => {
    let active = true;
    fetch("/api/transactions/prestamos", { credentials: "same-origin" })
      .then((response) => response.ok ? response.json() : Promise.reject(new Error("No fue posible cargar las personas")))
      .then((body: { people?: LoanPersonOption[] }) => {
        if (active) setPeople(Array.isArray(body.people) ? body.people : []);
      })
      .catch(() => {
        if (active) setPeople([]);
      });
    return () => { active = false; };
  }, []);

  const direction = useWatch({ control, name: "direction", defaultValue: "receivable" });
  const entryType = useWatch({ control, name: "entryType", defaultValue: "loan" });
  const personId = useWatch({ control, name: "personId" });
  const fechaVal = useWatch({ control, name: "fecha", defaultValue: todayDDMMYYYY() });

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      <div className="space-y-1">
        <label className="text-sm font-medium">Fecha</label>
        <Input
          type="date"
          value={toInputDate(fechaVal)}
          onChange={(e) => setValue("fecha", fromInputDate(e.target.value), { shouldValidate: true })}
        />
        {errors.fecha && <p className="text-xs text-rose-400">{errors.fecha.message}</p>}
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
          className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-ring"
        >
          <option value="" disabled={entryType === "payment"}>Nueva persona…</option>
          {people.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
        </select>
        {!personId && entryType === "loan" && <Input placeholder="Nombre de la nueva persona" autoComplete="off" {...register("persona")} />}
        {!personId && entryType === "payment" && <p className="rounded-lg bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">Selecciona una persona existente para aplicar el abono.</p>}
        {personId && <p className="text-xs text-muted-foreground">Persona existente seleccionada.</p>}
        {errors.persona && <p className="text-xs text-rose-400">{errors.persona.message}</p>}
        {errors.personId && <p className="text-xs text-rose-400">{errors.personId.message}</p>}
      </div>

      <div className="space-y-1">
        <label className="text-sm font-medium">Relación</label>
        <div className="flex rounded-md border border-input overflow-hidden">
          {(["receivable", "payable"] as const).map((value, i) => (
            <button key={value} type="button"
              onClick={() => setValue("direction", value, { shouldValidate: true })}
              className={cn("flex-1 h-8 px-1 text-xs font-medium transition-colors",
                i > 0 && "border-l border-input",
                direction === value ? "bg-primary text-primary-foreground" : "bg-transparent hover:bg-muted"
              )}
            >{value === "receivable" ? "Me deben" : "Yo debo"}</button>
          ))}
        </div>
        {errors.direction && <p className="text-xs text-rose-400">{errors.direction.message}</p>}
      </div>

      <div className="space-y-1">
        <label className="text-sm font-medium">Tipo</label>
        <div className="flex rounded-md border border-input overflow-hidden">
          {(["loan", "payment"] as const).map((value, i) => (
            <button key={value} type="button" onClick={() => setValue("entryType", value, { shouldValidate: true })} className={cn("flex-1 h-8 px-1 text-xs font-medium transition-colors", i > 0 && "border-l border-input", entryType === value ? "bg-primary text-primary-foreground" : "bg-transparent hover:bg-muted")}>{value === "loan" ? "Préstamo" : "Abono"}</button>
          ))}
        </div>
        {errors.entryType && <p className="text-xs text-rose-400">{errors.entryType.message}</p>}
        {entryType === "payment" && !personId && <p className="text-xs text-amber-500">Para un abono selecciona una persona existente; así se descuenta de la deuda correcta.</p>}
      </div>

      <div>
        <div className="space-y-1">
          <label className="text-sm font-medium">Monto (COP)</label>
          <Input
            type="number"
            inputMode="numeric"
            min="1"
            step="1"
            placeholder="0"
            {...register("monto", { valueAsNumber: true })}
          />
          {errors.monto && <p className="text-xs text-rose-400">{errors.monto.message}</p>}
        </div>
      </div>

      <div className="space-y-1">
        <label className="text-sm font-medium">Observaciones</label>
        <Input placeholder="Opcional" {...register("observaciones")} />
      </div>

      <Button type="submit" disabled={isSubmitting} className="w-full">
        {isSubmitting ? "Guardando..." : "Registrar movimiento"}
      </Button>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Buseta form
// ---------------------------------------------------------------------------

const BUSETA_FIELDS: { name: keyof BusetaInput; label: string }[] = [
  { name: "pasajeros", label: "Pasajeros" },
  { name: "precioPasaje", label: "Precio pasaje" },
  { name: "brutoTotal", label: "Bruto total" },
  { name: "acpm", label: "ACPM" },
  { name: "basico", label: "Básico" },
  { name: "varios", label: "Varios" },
  { name: "montajeLlanta", label: "Montaje llanta" },
  { name: "otros", label: "Otros" },
  { name: "totalGastos", label: "Total gastos" },
  { name: "netoTotal", label: "Neto total" },
];

function BusetaForm({ onSubmit, isSubmitting }: { onSubmit: (d: BusetaInput) => Promise<void>; isSubmitting: boolean }) {
  const { register, handleSubmit, setValue, control, formState: { errors } } =
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    useForm<BusetaInput>({ resolver: zodResolver(busetaSchema) as any, defaultValues: { fecha: todayDDMMYYYY(), buseta: "", ruta: "", pasajeros: 0, precioPasaje: 0, brutoTotal: 0, acpm: 0, basico: 0, varios: 0, montajeLlanta: 0, otros: 0, totalGastos: 0, netoTotal: 0, nota: "" } });

  const fechaVal = useWatch({ control, name: "fecha", defaultValue: todayDDMMYYYY() });

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1">
          <label className="text-sm font-medium">Fecha</label>
          <Input
            type="date"
            value={toInputDate(fechaVal)}
            onChange={(e) => setValue("fecha", fromInputDate(e.target.value), { shouldValidate: true })}
          />
          {errors.fecha && <p className="text-xs text-rose-400">{errors.fecha.message}</p>}
        </div>
        <div className="space-y-1">
          <label className="text-sm font-medium">Buseta</label>
          <Input placeholder="Ej: Bus 01" {...register("buseta")} />
          {errors.buseta && <p className="text-xs text-rose-400">{errors.buseta.message}</p>}
        </div>
      </div>
      <div className="space-y-1">
        <label className="text-sm font-medium">Ruta</label>
        <Input placeholder="Opcional" {...register("ruta")} />
      </div>
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Ingresos</p>
      <div className="grid grid-cols-3 gap-3">
        {BUSETA_FIELDS.slice(0, 3).map(({ name, label }) => (
          <div key={name} className="space-y-1">
            <label className="text-xs font-medium text-muted-foreground">{label}</label>
            <Input type="number" inputMode="numeric" min="0" step="1" placeholder="0" {...register(name, { valueAsNumber: true })} />
          </div>
        ))}
      </div>
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Gastos</p>
      <div className="grid grid-cols-3 gap-3">
        {BUSETA_FIELDS.slice(3, 9).map(({ name, label }) => (
          <div key={name} className="space-y-1">
            <label className="text-xs font-medium text-muted-foreground">{label}</label>
            <Input type="number" inputMode="numeric" min="0" step="1" placeholder="0" {...register(name, { valueAsNumber: true })} />
          </div>
        ))}
      </div>
      <div className="space-y-1">
        <label className="text-sm font-medium">Neto total</label>
        <Input type="number" inputMode="numeric" step="1" placeholder="0" {...register("netoTotal", { valueAsNumber: true })} />
      </div>
      <div className="space-y-1">
        <label className="text-sm font-medium">Nota</label>
        <Input placeholder="Opcional" {...register("nota")} />
      </div>
      <Button type="submit" disabled={isSubmitting} className="w-full">
        {isSubmitting ? "Guardando..." : "Registrar viaje"}
      </Button>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Portafolio form
// ---------------------------------------------------------------------------

function PortafolioForm({ onSubmit, isSubmitting }: { onSubmit: (d: PortafolioInput) => Promise<void>; isSubmitting: boolean }) {
  const { register, handleSubmit, setValue, control, formState: { errors } } =
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    useForm<PortafolioInput>({ resolver: zodResolver(portafolioSchema) as any, defaultValues: { etf: "GOOG", nombre: "", fechaCompra: todayDDMMYYYY(), cantidad: undefined, precioCompra: undefined, inversionInicial: undefined } });

  const etf = useWatch({ control, name: "etf", defaultValue: "GOOG" });
  const fechaCompraVal = useWatch({ control, name: "fechaCompra", defaultValue: todayDDMMYYYY() });

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1">
          <label className="text-sm font-medium">Activo</label>
          <div className="flex rounded-md border border-input overflow-hidden">
            {(["GOOG", "BTC"] as const).map((v, i) => (
              <button key={v} type="button"
                onClick={() => setValue("etf", v, { shouldValidate: true })}
                className={cn("flex-1 h-8 text-xs font-medium transition-colors",
                  i > 0 && "border-l border-input",
                  etf === v ? "bg-primary text-primary-foreground" : "bg-transparent hover:bg-muted"
                )}
              >{v}</button>
            ))}
          </div>
          {errors.etf && <p className="text-xs text-rose-400">{errors.etf.message}</p>}
        </div>
        <div className="space-y-1">
          <label className="text-sm font-medium">Fecha compra</label>
          <Input
            type="date"
            value={toInputDate(fechaCompraVal)}
            onChange={(e) => setValue("fechaCompra", fromInputDate(e.target.value), { shouldValidate: true })}
          />
          {errors.fechaCompra && <p className="text-xs text-rose-400">{errors.fechaCompra.message}</p>}
        </div>
      </div>
      <div className="space-y-1">
        <label className="text-sm font-medium">Nombre / descripción</label>
        <Input placeholder="Ej: Compra Google Q1" {...register("nombre")} />
        {errors.nombre && <p className="text-xs text-rose-400">{errors.nombre.message}</p>}
      </div>
      <div className="grid grid-cols-3 gap-3">
        {([["cantidad", "Cantidad"], ["precioCompra", "Precio (USD)"], ["inversionInicial", "Inversión (USD)"]] as const).map(([name, label]) => (
          <div key={name} className="space-y-1">
            <label className="text-xs font-medium text-muted-foreground">{label}</label>
            <Input type="number" inputMode="decimal" min="0" step="any" placeholder="0.00" {...register(name, { valueAsNumber: true })} />
          </div>
        ))}
      </div>
      <Button type="submit" disabled={isSubmitting} className="w-full">
        {isSubmitting ? "Guardando..." : "Agregar posición"}
      </Button>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Main drawer
// ---------------------------------------------------------------------------

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelectCajaChile: () => void;
}

export default function QuickAddDrawer({ open, onOpenChange, onSelectCajaChile }: Props) {
  const router = useRouter();
  const [selected, setSelected] = useState<ModuleId | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (open) setSelected(null);
  }, [open]);

  async function submitCajaColombia(data: CajaColombiaFormValues) {
    await submitCaja("caja-colombia", {
      fecha: data.fecha,
      movementKind: data.movementKind,
      categorySlug: data.categorySlug,
      walletSlug: data.walletSlug,
      descripcion: data.descripcion,
      monto: data.monto,
    });
  }

  async function submitCaja(moduleId: "caja-chile" | "caja-colombia", payload: object) {
    setIsSubmitting(true);
    try {
      const res = await fetch(`/api/transactions/${moduleId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.error ?? "Error al guardar");
      }
      toast.success("Transacción agregada");
      onOpenChange(false);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Error desconocido");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function submitPrestamo(data: LoanEntryInput) {
    setIsSubmitting(true);
    try {
      const res = await fetch("/api/transactions/prestamos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.error ?? "Error al guardar");
      }
      toast.success("Préstamo registrado");
      onOpenChange(false);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Error desconocido");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function submitGeneric(path: string, data: object, successMsg: string) {
    setIsSubmitting(true);
    try {
      const res = await fetch(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.error ?? "Error al guardar");
      }
      toast.success(successMsg);
      onOpenChange(false);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Error desconocido");
    } finally {
      setIsSubmitting(false);
    }
  }

  const selectedModule = MODULES.find((m) => m.id === selected);

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent>
        <DrawerHeader>
          {selected ? (
            <div className="flex items-center gap-2">
              <button
                onClick={() => setSelected(null)}
                className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-muted transition-colors text-muted-foreground hover:text-foreground"
                aria-label="Volver"
              >
                <FiChevronLeft size={18} />
              </button>
              <DrawerTitle>{selectedModule?.label}</DrawerTitle>
            </div>
          ) : (
            <DrawerTitle>¿Dónde registrar?</DrawerTitle>
          )}
        </DrawerHeader>

        <div className="px-4 pb-2 overflow-y-auto">
          {!selected && (
            <div className="space-y-2">
              {MODULES.map((mod) => (
                <button
                  key={mod.id}
                  onClick={() => {
                    if (mod.id === "caja-chile") {
                      onOpenChange(false);
                      onSelectCajaChile();
                      return;
                    }
                    if (mod.id === "portafolio") {
                      onOpenChange(false);
                      router.push("/portafolio");
                      return;
                    }
                    setSelected(mod.id);
                  }}
                  className="w-full flex items-center gap-3 rounded-xl border border-border p-4 text-left hover:bg-muted/50 active:scale-[0.98] transition-all"
                >
                  <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${mod.color}`}>
                    {mod.icon}
                  </span>
                  <div>
                    <p className="font-medium text-sm">{mod.label}</p>
                    <p className="text-xs text-muted-foreground">{mod.sublabel}</p>
                  </div>
                </button>
              ))}
            </div>
          )}

          {selected === "caja-colombia" && (
            <CajaColombiaForm onSubmit={submitCajaColombia} isSubmitting={isSubmitting} />
          )}
          {selected === "prestamos" && (
            <PrestamoForm onSubmit={submitPrestamo} isSubmitting={isSubmitting} />
          )}
          {selected === "busetas" && (
            <BusetaForm
              onSubmit={(d) => submitGeneric("/api/transactions/busetas", d, "Viaje registrado")}
              isSubmitting={isSubmitting}
            />
          )}
          {selected === "portafolio" && (
            <PortafolioForm
              onSubmit={(d) => submitGeneric("/api/transactions/portafolio", d, "Posición agregada")}
              isSubmitting={isSubmitting}
            />
          )}
        </div>

        <DrawerFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} className="w-full">
            Cancelar
          </Button>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}
