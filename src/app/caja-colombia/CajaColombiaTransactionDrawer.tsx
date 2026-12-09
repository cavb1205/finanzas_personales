"use client";

import { useEffect, useState } from "react";
import { useForm, useWatch, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { z } from "zod";
import { cajaColombiaCategorizedTransactionSchema } from "@/lib/schemas";
import type { Transaction } from "@/lib/sheets";
import { rowFingerprint } from "@/lib/utils";
import { CAJA_COLOMBIA_CATEGORIES, CAJA_COLOMBIA_WALLETS } from "@/lib/finance/caja-colombia-taxonomy";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type FormValues = z.infer<typeof cajaColombiaCategorizedTransactionSchema>;

interface TransactionRow extends Transaction {
  rowIndex: number;
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editRow?: TransactionRow;
  onSuccess?: () => void;
  categories?: ReadonlyArray<{ slug: string; name: string; kind: "income" | "expense" }>;
}

const DEFAULT_CATEGORIES = CAJA_COLOMBIA_CATEGORIES.map((category) => ({ slug: category.slug, name: category.name, kind: category.kind }));

function todayDDMMYYYY(): string {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
}

function toInputDate(value: string): string {
  const [day, month, year] = value.split("/");
  return day && month && year ? `${year}-${month}-${day}` : "";
}

function fromInputDate(value: string): string {
  const [year, month, day] = value.split("-");
  return year && month && day ? `${day}/${month}/${year}` : "";
}

function categorySlugForTransaction(transaction: Transaction, categories: ReadonlyArray<{ slug: string; name: string; kind: "income" | "expense" }>): string {
  const category = categories.find((item) => item.name.toLowerCase() === transaction.categoria.toLowerCase());
  if (category) return category.slug;
  return transaction.ingreso > 0 ? "other-income" : "other-expense";
}

function txToForm(transaction: Transaction, categories: ReadonlyArray<{ slug: string; name: string; kind: "income" | "expense" }>): FormValues {
  const movementKind = transaction.ingreso > 0 ? "income" : "expense";
  const categorySlug = categorySlugForTransaction(transaction, categories);
  const selectedCategory = categories.find((category) => category.slug === categorySlug);
  const normalizedCategorySlug = selectedCategory?.kind === movementKind
    ? categorySlug
    : movementKind === "income" ? "other-income" : "other-expense";
  return {
    fecha: transaction.fecha,
    movementKind,
    categorySlug: normalizedCategorySlug,
    walletSlug: transaction.walletSlug === "cash" ? "cash" : "bank",
    descripcion: transaction.descripcion,
    monto: transaction.ingreso > 0 ? transaction.ingreso : transaction.gasto,
  };
}

function originalFingerprint(transaction: Transaction): string {
  return rowFingerprint(transaction.rawRow ?? [
    transaction.fecha,
    transaction.categoria,
    transaction.descripcion,
    transaction.ingreso > 0 ? String(transaction.ingreso) : "",
    transaction.gasto > 0 ? String(transaction.gasto) : "",
  ]);
}

type CategoryOption = { slug: string; name: string; kind: "income" | "expense" };

export default function CajaColombiaTransactionDrawer({ open, onOpenChange, editRow, onSuccess, categories: categoriesProp }: Props) {
  const isEdit = Boolean(editRow);
  // Abierto desde el botón "+" global no recibe categorías: las pide a la base
  // para mostrar las mismas activas que el módulo (la lista fija es solo respaldo).
  const [loadedCategories, setLoadedCategories] = useState<CategoryOption[] | null>(null);
  const categories = categoriesProp ?? loadedCategories ?? DEFAULT_CATEGORIES;
  const resetCategories = categoriesProp ?? DEFAULT_CATEGORIES;

  useEffect(() => {
    if (!open || categoriesProp || loadedCategories) return;
    let active = true;
    fetch("/api/transactions/caja-colombia/categories", { credentials: "same-origin" })
      .then((response) => (response.ok ? response.json() : null))
      .then((body: { categories?: Array<{ slug: string; name: string; entryKind: "income" | "expense"; isActive: boolean }> } | null) => {
        const options = (body?.categories ?? [])
          .filter((category) => category.isActive)
          .map((category) => ({ slug: category.slug, name: category.name, kind: category.entryKind }));
        if (active && options.length > 0) setLoadedCategories(options);
      })
      .catch(() => undefined);
    return () => { active = false; };
  }, [open, categoriesProp, loadedCategories]);
  const { register, handleSubmit, setValue, reset, control, formState: { errors, isSubmitting } } = useForm<FormValues>({
    resolver: zodResolver(cajaColombiaCategorizedTransactionSchema) as Resolver<FormValues>,
    defaultValues: {
      fecha: todayDDMMYYYY(),
      movementKind: "expense",
      categorySlug: "other-expense",
      walletSlug: "bank",
      descripcion: "",
      monto: undefined,
    },
  });

  const movementKind = useWatch({ control, name: "movementKind", defaultValue: "expense" });
  const categorySlug = useWatch({ control, name: "categorySlug", defaultValue: "other-expense" });
  const walletSlug = useWatch({ control, name: "walletSlug", defaultValue: "bank" });
  const fecha = useWatch({ control, name: "fecha", defaultValue: todayDDMMYYYY() });
  const availableCategories = categories.filter((category) => category.kind === movementKind);

  useEffect(() => {
    if (open && editRow) reset(txToForm(editRow, resetCategories));
    if (open && !editRow) reset({ fecha: todayDDMMYYYY(), movementKind: "expense", categorySlug: "other-expense", walletSlug: "bank", descripcion: "", monto: undefined });
  }, [open, editRow, reset, resetCategories]);

  async function onSubmit(data: FormValues) {
    try {
      const body: Record<string, unknown> = { ...data };
      if (isEdit && editRow) {
        body.rowIndex = editRow.rowIndex;
        body.fingerprint = originalFingerprint(editRow);
      }
      const response = await fetch("/api/transactions/caja-colombia", {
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
    <Dialog open={open} onOpenChange={onOpenChange} disablePointerDismissal>
      <DialogContent className="w-[calc(100%-2rem)] sm:w-[28rem]" showCloseButton>
        <DialogHeader>
          <DialogTitle>{isEdit ? "Editar movimiento" : "Nuevo movimiento"}</DialogTitle>
        </DialogHeader>
        <form id="caja-colombia-form" onSubmit={handleSubmit(onSubmit)} className="max-h-[70svh] space-y-4 overflow-y-auto px-0.5">
          <div className="space-y-1">
            <label className="text-sm font-medium">Fecha</label>
            <Input type="date" value={toInputDate(fecha)} onChange={(event) => setValue("fecha", fromInputDate(event.target.value), { shouldValidate: true })} />
            {errors.fecha && <p className="text-xs text-rose-500">{errors.fecha.message}</p>}
          </div>

          <div className="space-y-1">
            <label className="text-sm font-medium">Tipo de movimiento</label>
            <div className="grid grid-cols-2 gap-2">
              {(["income", "expense"] as const).map((kind) => (
                <button key={kind} type="button" onClick={() => { setValue("movementKind", kind, { shouldValidate: true }); setValue("categorySlug", kind === "income" ? "other-income" : "other-expense", { shouldValidate: true }); }} className={cn("min-h-11 rounded-xl border text-sm font-semibold transition-colors", movementKind === kind ? kind === "income" ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" : "border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300" : "border-input hover:bg-muted")}>
                  {kind === "income" ? "Ingreso" : "Egreso"}
                </button>
              ))}
            </div>
            {errors.movementKind && <p className="text-xs text-rose-500">{errors.movementKind.message}</p>}
          </div>

          <div className="space-y-1">
            <label className="text-sm font-medium">Categoría</label>
            <select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={categorySlug} onChange={(event) => setValue("categorySlug", event.target.value as FormValues["categorySlug"], { shouldValidate: true })}>
              {availableCategories.map((category) => <option key={category.slug} value={category.slug}>{category.name}</option>)}
            </select>
            {errors.categorySlug && <p className="text-xs text-rose-500">{errors.categorySlug.message}</p>}
          </div>

          <div className="space-y-1">
            <label className="text-sm font-medium">Cuenta afectada</label>
            <div className="grid grid-cols-2 gap-2">
              {CAJA_COLOMBIA_WALLETS.map((wallet) => <button key={wallet.slug} type="button" onClick={() => setValue("walletSlug", wallet.slug, { shouldValidate: true })} className={cn("min-h-12 rounded-xl border px-3 text-left transition-colors", walletSlug === wallet.slug ? "border-sky-500/40 bg-sky-500/10" : "border-input hover:bg-muted")}><span className="block text-sm font-semibold">{wallet.label}</span><span className="block text-xs text-muted-foreground">{wallet.detail}</span></button>)}
            </div>
            {errors.walletSlug && <p className="text-xs text-rose-500">{errors.walletSlug.message}</p>}
          </div>

          <div className="space-y-1">
            <label className="text-sm font-medium">Descripción</label>
            <Input placeholder="Ej: Abono de Jorge" {...register("descripcion")} />
            {errors.descripcion && <p className="text-xs text-rose-500">{errors.descripcion.message}</p>}
          </div>

          <div className="space-y-1">
            <label className="text-sm font-medium">Monto (COP)</label>
            <Input type="number" inputMode="numeric" min="1" step="1" placeholder="0" {...register("monto", { valueAsNumber: true })} />
            {errors.monto && <p className="text-xs text-rose-500">{errors.monto.message}</p>}
          </div>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isSubmitting}>Cancelar</Button>
          <Button type="submit" form="caja-colombia-form" disabled={isSubmitting}>{isSubmitting ? "Guardando…" : isEdit ? "Guardar cambios" : "Registrar"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
