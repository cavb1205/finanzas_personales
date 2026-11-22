"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { FiAlertTriangle, FiCheckCircle, FiSave, FiTarget } from "react-icons/fi";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatCLP } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { CajaChileBudgetOverview } from "@/lib/finance/caja-chile-budgets";

function initialDrafts(categories: CajaChileBudgetOverview["categories"]): Record<number, string> {
  return Object.fromEntries(categories.map((category) => [category.categoryId, category.monthlyLimit?.toString() ?? ""]));
}

export default function BudgetManager({ overview }: { overview: CajaChileBudgetOverview }) {
  const router = useRouter();
  const [drafts, setDrafts] = useState(() => initialDrafts(overview.categories));
  const [isSaving, setIsSaving] = useState(false);
  const groups = useMemo(() => {
    const grouped = new Map<string, CajaChileBudgetOverview["categories"]>();
    for (const category of overview.categories) {
      const current = grouped.get(category.groupName) ?? [];
      current.push(category);
      grouped.set(category.groupName, current);
    }
    return Array.from(grouped.entries());
  }, [overview.categories]);

  async function saveBudgets(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const budgets = overview.categories.map((category) => ({
      categoryId: category.categoryId,
      monthlyLimit: Number(drafts[category.categoryId] || 0),
    }));
    if (budgets.some((budget) => !Number.isFinite(budget.monthlyLimit) || budget.monthlyLimit < 0)) {
      toast.error("Revisa los montos: usa solo números positivos.");
      return;
    }

    setIsSaving(true);
    try {
      const response = await fetch("/api/transactions/caja-chile/budgets", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ budgets }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result?.error ?? "No se pudieron guardar los presupuestos");
      toast.success("Presupuestos mensuales guardados");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudieron guardar los presupuestos");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <form onSubmit={saveBudgets} className="space-y-6">
      <section className="rounded-3xl border bg-card p-5 shadow-sm sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex gap-3">
            <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
              <FiTarget size={19} />
            </span>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">Límites base</p>
              <h2 className="mt-1 text-xl font-bold">Presupuestos de {overview.monthLabel}</h2>
              <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">Escribe cuánto quieres destinar cada mes. Deja una categoría vacía si no quieres controlarla; guardar un campo vacío quita su límite.</p>
            </div>
          </div>
          <Button type="submit" disabled={isSaving} className="min-h-11 shrink-0">
            <FiSave aria-hidden="true" className="mr-2" size={16} />
            {isSaving ? "Guardando…" : "Guardar límites"}
          </Button>
        </div>
      </section>

      {overview.alerts.length > 0 && (
        <section aria-label="Alertas de presupuestos" className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4">
          <div className="flex gap-3 text-sm">
            <FiAlertTriangle aria-hidden="true" className="mt-0.5 shrink-0 text-amber-500" size={17} />
            <p>
              <span className="font-semibold">{overview.alerts.length} {overview.alerts.length === 1 ? "categoría necesita" : "categorías necesitan"} atención:</span>{" "}
              {overview.alerts.slice(0, 3).map((category) => `${category.name} (${Math.round((category.usage ?? 0) * 100)}%)`).join(", ")}.
            </p>
          </div>
        </section>
      )}

      <div className="grid gap-5 xl:grid-cols-2">
        {groups.map(([groupName, categories]) => (
          <section key={groupName} aria-labelledby={`budget-group-${groupName}`} className="rounded-3xl border bg-card p-5 shadow-sm sm:p-6">
            <h3 id={`budget-group-${groupName}`} className="text-base font-bold">{groupName}</h3>
            <div className="mt-4 space-y-4">
              {categories.map((category) => {
                const usage = category.usage ?? 0;
                const isAlert = usage >= 0.8;
                const inputId = `budget-${category.categoryId}`;
                return (
                  <div key={category.categoryId} className="rounded-2xl border bg-muted/20 p-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <label htmlFor={inputId} className="text-sm font-semibold">{category.name}</label>
                        <p className="mt-1 text-xs text-muted-foreground">Gastado este mes: <span className={cn("font-mono font-semibold", isAlert ? "text-amber-600 dark:text-amber-400" : "text-foreground")}>{formatCLP(category.spent)}</span></p>
                      </div>
                      <div className="w-full sm:w-40">
                        <span className="sr-only">Límite mensual para {category.name}</span>
                        <div className="relative">
                          <span aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">$</span>
                          <Input
                            id={inputId}
                            type="number"
                            inputMode="numeric"
                            min="0"
                            step="1000"
                            placeholder="Sin límite"
                            value={drafts[category.categoryId] ?? ""}
                            onChange={(event) => setDrafts((current) => ({ ...current, [category.categoryId]: event.target.value }))}
                            className="h-11 pl-7 font-mono"
                            aria-describedby={`${inputId}-help`}
                          />
                        </div>
                      </div>
                    </div>
                    {category.monthlyLimit !== null && (
                      <>
                        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted">
                          <div className={cn("h-full rounded-full", usage >= 1 ? "bg-rose-500" : usage >= 0.8 ? "bg-amber-500" : "bg-emerald-500")} style={{ width: `${Math.min(usage * 100, 100)}%` }} />
                        </div>
                        <p id={`${inputId}-help`} className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
                          {usage >= 1 ? <FiAlertTriangle aria-hidden="true" className="text-rose-500" size={14} /> : <FiCheckCircle aria-hidden="true" className={usage >= 0.8 ? "text-amber-500" : "text-emerald-500"} size={14} />}
                          {usage >= 1
                            ? `${formatCLP(Math.abs(category.remaining ?? 0))} por encima del límite.`
                            : `${formatCLP(category.remaining ?? 0)} disponibles · ${Math.round(usage * 100)}% usado.`}
                        </p>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </form>
  );
}
