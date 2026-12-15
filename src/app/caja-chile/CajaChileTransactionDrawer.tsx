"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { Controller, useForm, useWatch, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { toast } from "sonner";
import { FiArrowDownLeft, FiArrowUpRight, FiChevronDown, FiRepeat } from "react-icons/fi";
import {
  cajaChileCategorizedTransactionSchema,
  type CajaChileCategorizedTransactionInput,
} from "@/lib/schemas";
import { CAJA_CHILE_CATEGORY_SEEDS } from "@/lib/finance/caja-chile-taxonomy";
import type { CajaChileCategory } from "@/lib/finance/caja-chile-categories";
import { rowFingerprint } from "@/lib/utils";
import type { Transaction } from "@/lib/sheets";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type TransactionRow = Transaction & { rowIndex: number };

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editRow?: TransactionRow;
  onSuccess?: () => void;
  categories?: CajaChileCategory[];
};

function todayDDMMYYYY(): string {
  const now = new Date();
  return `${String(now.getDate()).padStart(2, "0")}/${String(now.getMonth() + 1).padStart(2, "0")}/${now.getFullYear()}`;
}

function toInputDate(value: string): string {
  const iso = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) return value;
  const [day, month, year] = value.split("/");
  return day && month && year ? `${year}-${month}-${day}` : "";
}

function fromInputDate(value: string): string {
  const [year, month, day] = value.split("-");
  return day && month && year ? `${day}/${month}/${year}` : "";
}

type FormCategory = Pick<CajaChileCategory, "slug" | "name" | "entryKind" | "groupName" | "moneyScope">;

function formCategories(categories?: CajaChileCategory[]): FormCategory[] {
  return categories === undefined
    ? CAJA_CHILE_CATEGORY_SEEDS
    : categories.filter((category) => category.isActive);
}

function defaultCategorySlug(kind: "income" | "expense", categories?: CajaChileCategory[]): string {
  return formCategories(categories).find((category) => category.entryKind === kind)?.slug ?? (kind === "income" ? "salary" : "groceries");
}

function categorySlugForLegacy(transaction: Transaction, kind: "income" | "expense", categories?: CajaChileCategory[]): string {
  const normalized = transaction.categoria.trim().toLocaleLowerCase("es-CL");
  const found = formCategories(categories).find(
    (category) => category.entryKind === kind && category.name.toLocaleLowerCase("es-CL") === normalized
  );
  return found?.slug ?? defaultCategorySlug(kind, categories);
}

function toFormValues(transaction?: TransactionRow, categories?: CajaChileCategory[]): CajaChileCategorizedTransactionInput {
  if (!transaction) {
    return {
      fecha: todayDDMMYYYY(),
      movementKind: "expense",
      categorySlug: defaultCategorySlug("expense", categories),
      moneyScope: "personal",
      descripcion: "",
      monto: 0,
      merchant: "",
      notes: "",
    };
  }

  const movementKind = transaction.ingreso > 0 ? "income" : "expense";
  return {
    fecha: transaction.fecha,
    movementKind,
    categorySlug: categorySlugForLegacy(transaction, movementKind, categories),
    moneyScope: transaction.moneyScope ?? "personal",
    descripcion: transaction.descripcion,
    monto: transaction.ingreso > 0 ? transaction.ingreso : transaction.gasto,
    merchant: transaction.merchant ?? "",
    notes: transaction.notes ?? "",
  };
}

function ErrorMessage({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className="text-sm text-destructive">
      {message}
    </p>
  );
}

export default function CajaChileTransactionDrawer({
  open,
  onOpenChange,
  editRow,
  onSuccess,
  categories,
}: Props) {
  const isEdit = Boolean(editRow);
  const [fetchedCategories, setFetchedCategories] = useState<CajaChileCategory[] | null>(null);
  const [categoryLoadError, setCategoryLoadError] = useState<string | null>(null);
  const [showDetails, setShowDetails] = useState(Boolean(editRow?.descripcion || editRow?.merchant || editRow?.notes));
  const [detailsSource, setDetailsSource] = useState<typeof editRow | "closed">(open ? editRow : "closed");
  const formId = useId();
  const dateId = `${formId}-date`;
  const descriptionId = `${formId}-description`;
  const amountId = `${formId}-amount`;

  const {
    register,
    handleSubmit,
    setValue,
    control,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CajaChileCategorizedTransactionInput>({
    resolver: zodResolver(cajaChileCategorizedTransactionSchema) as Resolver<CajaChileCategorizedTransactionInput>,
    defaultValues: toFormValues(editRow, categories),
    mode: "onSubmit",
    reValidateMode: "onBlur",
    shouldUnregister: true,
  });

  const movementKind = useWatch({ control, name: "movementKind", defaultValue: "expense" });
  const selectedCategory = useWatch({ control, name: "categorySlug", defaultValue: "groceries" });
  const moneyScope = useWatch({ control, name: "moneyScope", defaultValue: "personal" });

  const resolvedCategories = categories ?? fetchedCategories;
  const isLoadingCategories = categories === undefined && fetchedCategories === null && categoryLoadError === null;

  const categoriesByGroup = useMemo(() => {
    const groups = new Map<string, FormCategory[]>();
    for (const category of formCategories(resolvedCategories ?? undefined)) {
      if (category.entryKind !== movementKind) continue;
      const group = groups.get(category.groupName) ?? [];
      group.push(category);
      groups.set(category.groupName, group);
    }
    return Array.from(groups.entries());
  }, [movementKind, resolvedCategories]);

  useEffect(() => {
    if (categories !== undefined || fetchedCategories !== null || categoryLoadError !== null) return;

    let cancelled = false;
    async function loadCategories() {
      try {
        const response = await fetch("/api/transactions/caja-chile/categories", { cache: "no-store" });
        const payload = await response.json().catch(() => null);
        if (!response.ok || !Array.isArray(payload?.categories)) {
          throw new Error(payload?.error ?? "No se pudieron cargar las categorías");
        }
        if (!cancelled) setFetchedCategories(payload.categories as CajaChileCategory[]);
      } catch (error) {
        if (!cancelled) {
          setCategoryLoadError(error instanceof Error ? error.message : "No se pudieron cargar las categorías");
        }
      }
    }

    void loadCategories();
    return () => {
      cancelled = true;
    };
  }, [categories, categoryLoadError, fetchedCategories]);

  useEffect(() => {
    if (!open) return;
    reset(toFormValues(editRow, categories));
  }, [categories, editRow, open, reset]);

  // Al abrir el panel (o cambiar la fila editada) se recalcula si el detalle va expandido.
  const currentDetailsSource = open ? editRow : "closed";
  if (detailsSource !== currentDetailsSource) {
    setDetailsSource(currentDetailsSource);
    if (open) setShowDetails(Boolean(editRow?.descripcion || editRow?.merchant || editRow?.notes));
  }

  useEffect(() => {
    if (!open || categories !== undefined || fetchedCategories === null) return;
    setValue("categorySlug", defaultCategorySlug(movementKind, fetchedCategories), { shouldValidate: true });
  }, [categories, fetchedCategories, movementKind, open, setValue]);

  function changeMovementKind(kind: "income" | "expense") {
    setValue("movementKind", kind, { shouldValidate: true });
    setValue("categorySlug", defaultCategorySlug(kind, resolvedCategories ?? undefined), { shouldValidate: true });
  }

  function retryCategories() {
    setCategoryLoadError(null);
    setFetchedCategories(null);
  }

  async function onSubmit(data: CajaChileCategorizedTransactionInput) {
    try {
      const original = editRow
        ? [
            editRow.fecha,
            editRow.categoria,
            editRow.descripcion,
            editRow.ingreso > 0 ? String(editRow.ingreso) : "",
            editRow.gasto > 0 ? String(editRow.gasto) : "",
          ]
        : undefined;

      const response = await fetch("/api/transactions/caja-chile", {
        method: isEdit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          original && editRow
            ? { ...data, rowIndex: editRow.rowIndex, fingerprint: rowFingerprint(original) }
            : data
        ),
      });

      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body?.error ?? "No se pudo guardar el movimiento");
      }

      toast.success(isEdit ? "Movimiento actualizado" : "Movimiento registrado");
      onOpenChange(false);
      onSuccess?.();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo guardar el movimiento");
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100svh-1rem)] w-[calc(100%-1rem)] overflow-y-auto rounded-2xl p-0 sm:max-w-xl">
        <DialogHeader className="sticky top-0 z-10 border-b bg-background/95 px-5 py-4 backdrop-blur">
          <DialogTitle>{isEdit ? "Editar movimiento" : "Registrar movimiento"}</DialogTitle>
          <DialogDescription>
            Clasifica el movimiento ahora para entender después en qué se usó el dinero.
          </DialogDescription>
        </DialogHeader>

        <form id={`${formId}-form`} onSubmit={handleSubmit(onSubmit)} className="space-y-6 px-5 py-5">
          <input type="hidden" {...register("movementKind")} />
          <input type="hidden" {...register("categorySlug")} />
          <input type="hidden" {...register("moneyScope")} />
          <fieldset className="space-y-2">
            <legend className="text-sm font-semibold">¿Qué ocurrió?</legend>
            <div className="grid grid-cols-2 gap-3">
              {([
                ["expense", "Gasto", FiArrowDownLeft, "El dinero salió de Caja Chile"],
                ["income", "Ingreso", FiArrowUpRight, "El dinero entró a Caja Chile"],
              ] as const).map(([value, label, Icon, help]) => (
                <label
                  key={value}
                  className={cn(
                    "flex min-h-16 cursor-pointer items-center gap-3 rounded-xl border px-4 transition-colors focus-within:ring-2 focus-within:ring-ring",
                    movementKind === value
                      ? value === "expense"
                        ? "border-rose-500 bg-rose-500/10"
                        : "border-emerald-500 bg-emerald-500/10"
                      : "border-border bg-card hover:bg-muted"
                  )}
                >
                  <input
                    type="radio"
                    className="sr-only"
                    checked={movementKind === value}
                    onChange={() => changeMovementKind(value)}
                    aria-label={help}
                  />
                  <Icon aria-hidden="true" className={value === "expense" ? "text-rose-500" : "text-emerald-500"} size={22} />
                  <span className="text-sm font-semibold">{label}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="space-y-2">
            <label htmlFor={amountId} className="text-sm font-semibold">Monto</label>
            <div className="relative">
              <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-lg text-muted-foreground">$</span>
              <Input
                id={amountId}
                type="number"
                inputMode="numeric"
                min="1"
                step="1"
                placeholder="0"
                className="h-16 pl-9 text-3xl font-semibold tracking-tight"
                aria-invalid={Boolean(errors.monto)}
                aria-describedby={errors.monto ? `${amountId}-error` : undefined}
                {...register("monto", { valueAsNumber: true })}
              />
            </div>
            <ErrorMessage id={`${amountId}-error`} message={errors.monto?.message} />
          </div>

          <fieldset className="space-y-3">
            <legend className="text-sm font-semibold">Categoría</legend>
            {isLoadingCategories ? (
              <p role="status" className="rounded-lg border border-dashed px-3 py-3 text-sm text-muted-foreground">
                Cargando tus categorías…
              </p>
            ) : categoryLoadError ? (
              <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-3 text-sm">
                <p>No se pudieron cargar las categorías. {categoryLoadError}</p>
                <Button type="button" variant="link" className="mt-1 h-auto min-h-8 px-0" onClick={retryCategories}>
                  Reintentar
                </Button>
              </div>
            ) : categoriesByGroup.length === 0 ? (
              <div role="alert" className="rounded-lg border border-dashed px-3 py-3 text-sm text-muted-foreground">
                No hay categorías activas para este tipo de movimiento. Activa o crea una antes de registrar.
              </div>
            ) : (
              <select
                aria-label="Categoría del movimiento"
                className="min-h-12 w-full rounded-xl border border-input bg-background px-3 text-base outline-none transition-shadow focus:ring-2 focus:ring-ring"
                value={selectedCategory}
                onChange={(event) => setValue("categorySlug", event.target.value, { shouldValidate: true })}
              >
                {categoriesByGroup.map(([group, groupCategories]) => (
                  <optgroup key={group} label={group}>
                    {groupCategories.map((category) => (
                      <option key={category.slug} value={category.slug}>{category.name}</option>
                    ))}
                  </optgroup>
                ))}
              </select>
            )}
            <ErrorMessage id={`${formId}-category-error`} message={errors.categorySlug?.message} />
          </fieldset>

          <fieldset className="space-y-2">
            <legend className="text-sm font-semibold">Ámbito</legend>
            <div className="grid grid-cols-3 gap-2">
              {([
                ["personal", "Personal"],
                ["work", "Trabajo"],
                ["shared", "Compartido"],
              ] as const).map(([value, label]) => (
                <label
                  key={value}
                  className={cn(
                    "flex min-h-11 cursor-pointer items-center justify-center rounded-lg border px-2 text-sm font-medium transition-colors focus-within:ring-2 focus-within:ring-ring",
                    moneyScope === value ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card hover:bg-muted"
                  )}
                >
                  <input
                    type="radio"
                    className="sr-only"
                    checked={moneyScope === value}
                    onChange={() => setValue("moneyScope", value, { shouldValidate: true })}
                  />
                  {label}
                </label>
              ))}
            </div>
            <ErrorMessage id={`${formId}-scope-error`} message={errors.moneyScope?.message} />
          </fieldset>

          <div className="space-y-2">
            <label htmlFor={dateId} className="text-sm font-semibold">Fecha</label>
            <Controller
              control={control}
              name="fecha"
              defaultValue={todayDDMMYYYY()}
              render={({ field }) => (
                <Input
                  id={dateId}
                  type="date"
                  ref={field.ref}
                  name={field.name}
                  value={toInputDate(field.value)}
                  onBlur={field.onBlur}
                  onChange={(event) => field.onChange(fromInputDate(event.target.value))}
                  aria-invalid={Boolean(errors.fecha)}
                  aria-describedby={errors.fecha ? `${dateId}-error` : undefined}
                />
              )}
            />
            <ErrorMessage id={`${dateId}-error`} message={errors.fecha?.message} />
          </div>

          <div className="rounded-xl border bg-muted/20">
            <button
              type="button"
              className="flex min-h-12 w-full items-center justify-between gap-3 px-3 text-left text-sm font-medium"
              aria-expanded={showDetails}
              onClick={() => setShowDetails((visible) => !visible)}
            >
              <span>Agregar descripción <span className="font-normal text-muted-foreground">(opcional)</span></span>
              <FiChevronDown aria-hidden="true" className={cn("transition-transform", showDetails && "rotate-180")} />
            </button>
            {showDetails && (
              <div className="space-y-2 border-t px-3 pb-3 pt-3">
                <label htmlFor={descriptionId} className="text-sm font-semibold">Descripción <span className="font-normal text-muted-foreground">(opcional)</span></label>
                <Input
                  id={descriptionId}
                  placeholder="Ej. Supermercado"
                  aria-invalid={Boolean(errors.descripcion)}
                  aria-describedby={errors.descripcion ? `${descriptionId}-error` : undefined}
                  {...register("descripcion")}
                />
                <ErrorMessage id={`${descriptionId}-error`} message={errors.descripcion?.message} />
              </div>
            )}
          </div>

          {!isEdit && (
            <Link
              href="/caja-chile/recurrentes"
              className="inline-flex min-h-10 items-center gap-2 text-sm font-medium text-primary underline-offset-4 hover:underline"
              onClick={() => onOpenChange(false)}
            >
              <FiRepeat aria-hidden="true" size={16} />
              ¿Se repite? Crear plantilla recurrente
            </Link>
          )}
        </form>

        <DialogFooter className="sticky bottom-0 border-t bg-background/95 px-5 py-4 backdrop-blur sm:justify-between">
          <Button type="button" variant="ghost" className="min-h-11" onClick={() => onOpenChange(false)} disabled={isSubmitting}>
            Cancelar
          </Button>
          <Button
            type="submit"
            form={`${formId}-form`}
            className="min-h-11"
            disabled={isSubmitting || isLoadingCategories || Boolean(categoryLoadError) || categoriesByGroup.length === 0}
          >
            {isSubmitting ? "Guardando…" : isEdit ? "Guardar cambios" : "Registrar movimiento"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
