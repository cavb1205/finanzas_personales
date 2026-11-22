"use client";

import { useMemo, useState } from "react";
import { toast } from "sonner";
import { FiArrowDownLeft, FiArrowUpRight, FiCheck, FiFilter } from "react-icons/fi";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatCLP } from "@/lib/format";
import type { CajaChileCategory, CajaChileReviewGroup } from "@/lib/finance/caja-chile-review";

type Filter = "all" | "expense" | "income";
type Scope = "personal" | "work" | "shared";

function groupId(group: CajaChileReviewGroup): string {
  return `${group.movementKind}:${group.descriptionKey}`;
}

function ReviewCard({
  group,
  categories,
  onApplied,
}: {
  group: CajaChileReviewGroup;
  categories: CajaChileCategory[];
  onApplied: (group: CajaChileReviewGroup) => void;
}) {
  const availableCategories = categories.filter((category) => category.entryKind === group.movementKind);
  const [categorySlug, setCategorySlug] = useState("");
  const [scope, setScope] = useState<Scope | "">("");
  const [isSaving, setIsSaving] = useState(false);
  const categoryId = `${groupId(group)}-category`;

  async function apply() {
    if (!categorySlug || !scope) return;
    setIsSaving(true);
    try {
      const response = await fetch("/api/transactions/caja-chile/review", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          descriptionKey: group.descriptionKey,
          movementKind: group.movementKind,
          categorySlug,
          moneyScope: scope,
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result?.error ?? "No se pudo aplicar la categoría");
      toast.success(`${result.updated} movimiento${result.updated === 1 ? "" : "s"} clasificado${result.updated === 1 ? "" : "s"} como ${result.categoryName}`);
      onApplied(group);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo aplicar la categoría");
    } finally {
      setIsSaving(false);
    }
  }

  const isExpense = group.movementKind === "expense";
  const Icon = isExpense ? FiArrowDownLeft : FiArrowUpRight;

  return (
    <article className="rounded-2xl border bg-card p-4 shadow-sm sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-semibold", isExpense ? "bg-rose-500/10 text-rose-600 dark:text-rose-400" : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400")}>
              <Icon aria-hidden="true" size={13} />
              {isExpense ? "Gasto" : "Ingreso"}
            </span>
            <span className="text-xs text-muted-foreground">{group.movementCount} movimiento{group.movementCount === 1 ? "" : "s"}</span>
          </div>
          <h2 className="mt-3 truncate text-lg font-semibold capitalize">{group.description}</h2>
        </div>
        <p className={cn("shrink-0 text-right font-mono text-sm font-bold", isExpense ? "text-rose-600 dark:text-rose-400" : "text-emerald-700 dark:text-emerald-400")}>
          {formatCLP(group.total)}
        </p>
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto]">
        <div className="space-y-2">
          <label htmlFor={categoryId} className="text-sm font-medium">Categoría real</label>
          <select
            id={categoryId}
            value={categorySlug}
            onChange={(event) => {
              const nextCategory = categories.find((category) => category.slug === event.target.value);
              setCategorySlug(event.target.value);
              setScope(nextCategory?.moneyScope ?? "");
            }}
            className="h-11 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <option value="" disabled>Selecciona una categoría</option>
            {availableCategories.map((category) => (
              <option key={category.slug} value={category.slug}>{category.groupName} · {category.name}</option>
            ))}
          </select>
        </div>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Ámbito</legend>
          <div className="grid grid-cols-3 gap-1 rounded-lg border border-input p-1">
            {(["personal", "work", "shared"] as const).map((value) => (
              <label key={value} className={cn("flex min-h-9 cursor-pointer items-center justify-center rounded-md px-2 text-xs font-medium transition-colors focus-within:ring-2 focus-within:ring-ring", scope === value ? "bg-primary text-primary-foreground" : "hover:bg-muted")}>
                <input type="radio" className="sr-only" checked={scope === value} onChange={() => setScope(value)} />
                {value === "personal" ? "Personal" : value === "work" ? "Trabajo" : "Compartido"}
              </label>
            ))}
          </div>
        </fieldset>
      </div>

      <Button onClick={apply} disabled={isSaving || !categorySlug || !scope} className="mt-5 min-h-11 w-full sm:w-auto">
        <FiCheck aria-hidden="true" className="mr-2" size={16} />
        {isSaving ? "Aplicando…" : `Aplicar a ${group.movementCount} movimiento${group.movementCount === 1 ? "" : "s"}`}
      </Button>
    </article>
  );
}

export default function CategoryReviewQueue({
  initialGroups,
  categories,
}: {
  initialGroups: CajaChileReviewGroup[];
  categories: CajaChileCategory[];
}) {
  const [groups, setGroups] = useState(initialGroups);
  const [filter, setFilter] = useState<Filter>("all");
  const visibleGroups = useMemo(
    () => groups.filter((group) => filter === "all" || group.movementKind === filter),
    [filter, groups]
  );
  const pendingMovements = groups.reduce((total, group) => total + group.movementCount, 0);

  return (
    <section aria-label="Movimientos pendientes de categorizar" className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-muted/30 px-3 py-2">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <FiFilter aria-hidden="true" size={16} />
          <span>{pendingMovements} movimientos en {groups.length} grupos</span>
        </div>
        <div className="flex rounded-lg border border-input p-1" role="group" aria-label="Filtrar movimientos pendientes">
          {(["all", "expense", "income"] as const).map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setFilter(value)}
              className={cn("min-h-9 rounded-md px-3 text-xs font-medium transition-colors", filter === value ? "bg-primary text-primary-foreground" : "hover:bg-muted")}
              aria-pressed={filter === value}
            >
              {value === "all" ? "Todos" : value === "expense" ? "Gastos" : "Ingresos"}
            </button>
          ))}
        </div>
      </div>

      <p aria-live="polite" className="sr-only">Quedan {pendingMovements} movimientos pendientes de clasificación.</p>

      <div className="grid gap-4 lg:grid-cols-2">
        {visibleGroups.map((group) => (
          <ReviewCard
            key={groupId(group)}
            group={group}
            categories={categories}
            onApplied={(applied) => setGroups((current) => current.filter((item) => groupId(item) !== groupId(applied)))}
          />
        ))}
      </div>

      {visibleGroups.length === 0 && (
        <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
          No hay movimientos pendientes para este filtro.
        </div>
      )}
    </section>
  );
}
