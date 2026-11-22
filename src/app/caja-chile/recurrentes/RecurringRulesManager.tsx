"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm, useWatch, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { FiCalendar, FiEdit2, FiPause, FiPlay, FiPlus, FiRepeat, FiTrash2, FiTrendingDown, FiTrendingUp } from "react-icons/fi";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { formatCLP } from "@/lib/format";
import { cajaChileRecurringRuleSchema, type CajaChileRecurringRuleInput } from "@/lib/schemas";
import type { CajaChileRecurringOverview, CajaChileRecurringRule } from "@/lib/finance/caja-chile-recurring";
import RecurringSchedule from "../RecurringSchedule";

const EMPTY_RULE: CajaChileRecurringRuleInput = { categoryId: 0, movementKind: "expense", moneyScope: "personal", description: "", amount: 0, dayOfMonth: 1, isActive: true };

function ruleInput(rule?: CajaChileRecurringRule): CajaChileRecurringRuleInput {
  return rule ? { categoryId: rule.categoryId, movementKind: rule.movementKind, moneyScope: rule.moneyScope, description: rule.description, amount: rule.amount, dayOfMonth: rule.dayOfMonth, isActive: rule.isActive } : EMPTY_RULE;
}

function formatDate(date: string): string {
  return new Intl.DateTimeFormat("es-CL", { day: "numeric", month: "long" }).format(new Date(`${date}T12:00:00`));
}

export default function RecurringRulesManager({ overview }: { overview: CajaChileRecurringOverview }) {
  const router = useRouter();
  const [editing, setEditing] = useState<CajaChileRecurringRule | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleting, setDeleting] = useState<CajaChileRecurringRule | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const { register, handleSubmit, reset, setValue, control, formState: { errors, isSubmitting } } = useForm<CajaChileRecurringRuleInput>({ resolver: zodResolver(cajaChileRecurringRuleSchema) as Resolver<CajaChileRecurringRuleInput>, defaultValues: EMPTY_RULE, mode: "onSubmit", reValidateMode: "onBlur" });
  const movementKind = useWatch({ control, name: "movementKind", defaultValue: "expense" });
  const categories = useMemo(() => overview.categories.filter((category) => category.entryKind === movementKind && category.isActive), [overview.categories, movementKind]);

  function openNew() { setEditing(null); reset(EMPTY_RULE); setDialogOpen(true); }
  function openEdit(rule: CajaChileRecurringRule) { setEditing(rule); reset(ruleInput(rule)); setDialogOpen(true); }
  async function request(method: "POST" | "PUT" | "DELETE", body: object) {
    const response = await fetch("/api/transactions/caja-chile/recurring", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result?.error ?? "No se pudo guardar la regla");
  }
  async function saveRule(data: CajaChileRecurringRuleInput) {
    try {
      await request(editing ? "PUT" : "POST", editing ? { ...data, id: editing.id } : data);
      toast.success(editing ? "Plantilla actualizada" : "Plantilla creada");
      setDialogOpen(false); router.refresh();
    } catch (error) { toast.error(error instanceof Error ? error.message : "No se pudo guardar la plantilla"); }
  }
  async function toggleRule(rule: CajaChileRecurringRule) {
    setBusyId(rule.id);
    try { await request("PUT", { ...ruleInput(rule), id: rule.id, isActive: !rule.isActive }); toast.success(rule.isActive ? "Plantilla pausada" : "Plantilla activada"); router.refresh(); }
    catch (error) { toast.error(error instanceof Error ? error.message : "No se pudo actualizar"); } finally { setBusyId(null); }
  }
  async function removeRule() {
    if (!deleting) return;
    setBusyId(deleting.id);
    try { await request("DELETE", { id: deleting.id }); toast.success("Plantilla eliminada"); setDeleting(null); router.refresh(); }
    catch (error) { toast.error(error instanceof Error ? error.message : "No se pudo eliminar"); } finally { setBusyId(null); }
  }
  return <>
    <section className="grid gap-3 sm:grid-cols-3">
      <Metric title="Ingresos recurrentes" value={overview.activeIncome} icon={FiTrendingUp} tone="income" />
      <Metric title="Gastos recurrentes" value={overview.activeExpenses} icon={FiTrendingDown} tone="expense" />
      <Metric title="Saldo planificado" value={overview.activeBalance} icon={FiRepeat} tone={overview.activeBalance >= 0 ? "income" : "expense"} />
    </section>
    <RecurringSchedule occurrences={overview.occurrences} />
    <section className="rounded-3xl border bg-card p-5 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div><p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">Plantillas</p><h2 className="mt-1 text-xl font-bold">Tu calendario recurrente</h2><p className="mt-1 text-sm text-muted-foreground">{overview.rules.filter((rule) => rule.isActive).length} activa{overview.rules.filter((rule) => rule.isActive).length === 1 ? "" : "s"} de {overview.rules.length} plantilla{overview.rules.length === 1 ? "" : "s"}.</p></div>
        <Button onClick={openNew} className="min-h-11"><FiPlus aria-hidden="true" className="mr-2" size={16} />Nueva plantilla</Button>
      </div>
      {overview.rules.length === 0 ? <div className="mt-6 rounded-2xl border border-dashed p-8 text-center"><FiRepeat aria-hidden="true" className="mx-auto text-muted-foreground" size={28} /><h3 className="mt-3 font-semibold">Aún no hay movimientos recurrentes</h3><p className="mt-1 text-sm text-muted-foreground">Crea los pagos, cobros o ingresos que quieres anticipar cada mes.</p></div> :
        <ol className="mt-6 divide-y">{overview.rules.map((rule) => <li key={rule.id} className={cn("flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between", !rule.isActive && "opacity-60")}>
          <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><p className="font-semibold">{rule.description}</p><Badge variant={rule.isActive ? "secondary" : "outline"}>{rule.isActive ? "Activa" : "Pausada"}</Badge></div><p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground"><span className="inline-flex items-center gap-1"><FiCalendar aria-hidden="true" size={12} />{rule.isActive ? `Próximo: ${formatDate(rule.nextOccurrence)}` : `Día ${rule.dayOfMonth}`}</span><span>· {rule.categoryName}</span><span>· {rule.moneyScope === "personal" ? "Personal" : rule.moneyScope === "work" ? "Trabajo" : "Compartido"}</span></p></div>
          <div className="flex items-center justify-between gap-3 sm:justify-end"><p className={cn("font-mono text-base font-bold", rule.movementKind === "income" ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400")}>{rule.movementKind === "income" ? "+" : "−"}{formatCLP(rule.amount)}</p><div className="flex gap-1"><Button variant="ghost" size="icon-sm" aria-label={`Editar ${rule.description}`} onClick={() => openEdit(rule)}><FiEdit2 aria-hidden="true" size={15} /></Button><Button variant="ghost" size="icon-sm" aria-label={rule.isActive ? `Pausar ${rule.description}` : `Activar ${rule.description}`} onClick={() => toggleRule(rule)} disabled={busyId === rule.id}>{rule.isActive ? <FiPause aria-hidden="true" size={15} /> : <FiPlay aria-hidden="true" size={15} />}</Button><Button variant="ghost" size="icon-sm" className="text-destructive" aria-label={`Eliminar ${rule.description}`} onClick={() => setDeleting(rule)}><FiTrash2 aria-hidden="true" size={15} /></Button></div></div>
        </li>)}</ol>}
    </section>
    <Dialog open={dialogOpen} onOpenChange={setDialogOpen}><DialogContent className="max-h-[calc(100svh-1rem)] overflow-y-auto sm:max-w-lg"><DialogHeader><DialogTitle>{editing ? "Editar plantilla" : "Nueva plantilla recurrente"}</DialogTitle><DialogDescription>Define un recordatorio mensual. Podrás registrar el movimiento real cuando ocurra.</DialogDescription></DialogHeader><form id="recurring-rule-form" onSubmit={handleSubmit(saveRule)} className="grid gap-4"><label className="space-y-1.5 text-sm font-medium">Tipo<select {...register("movementKind", { onChange: () => setValue("categoryId", 0, { shouldValidate: true }) })} className="h-11 w-full rounded-lg border bg-background px-3"><option value="expense">Gasto</option><option value="income">Ingreso</option></select></label><label className="space-y-1.5 text-sm font-medium">Categoría<select {...register("categoryId", { valueAsNumber: true })} className="h-11 w-full rounded-lg border bg-background px-3" defaultValue=""><option value="0" disabled>Selecciona una categoría</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.groupName} · {category.name}</option>)}</select>{errors.categoryId && <span className="text-xs text-destructive">Selecciona una categoría</span>}</label><div className="grid gap-4 sm:grid-cols-2"><label className="space-y-1.5 text-sm font-medium">Monto<Input type="number" inputMode="numeric" min="1" step="1" {...register("amount", { valueAsNumber: true })} /></label><label className="space-y-1.5 text-sm font-medium">Día del mes<Input type="number" inputMode="numeric" min="1" max="28" {...register("dayOfMonth", { valueAsNumber: true })} /></label></div><label className="space-y-1.5 text-sm font-medium">Descripción<Input placeholder="Ej. Arriendo" {...register("description")} /></label><fieldset className="space-y-2"><legend className="text-sm font-medium">Ámbito</legend><div className="grid grid-cols-3 gap-2">{([['personal','Personal'],['work','Trabajo'],['shared','Compartido']] as const).map(([value,label]) => <label key={value} className="flex cursor-pointer items-center justify-center rounded-lg border px-2 py-2 text-sm has-[:checked]:border-primary has-[:checked]:bg-primary has-[:checked]:text-primary-foreground"><input type="radio" value={value} className="sr-only" {...register("moneyScope")} />{label}</label>)}</div></fieldset><label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4" {...register("isActive")} />Activar al guardar</label></form><DialogFooter><Button variant="outline" type="button" onClick={() => setDialogOpen(false)} disabled={isSubmitting}>Cancelar</Button><Button type="submit" form="recurring-rule-form" disabled={isSubmitting}>{isSubmitting ? "Guardando…" : "Guardar plantilla"}</Button></DialogFooter></DialogContent></Dialog>
    <Dialog open={Boolean(deleting)} onOpenChange={(open) => { if (!open) setDeleting(null); }}><DialogContent><DialogHeader><DialogTitle>Eliminar plantilla</DialogTitle><DialogDescription>Se eliminará “{deleting?.description}”. Esto no elimina movimientos que ya hayas registrado.</DialogDescription></DialogHeader><DialogFooter><Button variant="outline" onClick={() => setDeleting(null)} disabled={busyId === deleting?.id}>Cancelar</Button><Button variant="destructive" onClick={removeRule} disabled={busyId === deleting?.id}>{busyId === deleting?.id ? "Eliminando…" : "Eliminar"}</Button></DialogFooter></DialogContent></Dialog>
  </>;
}

function Metric({ title, value, icon: Icon, tone }: { title: string; value: number; icon: typeof FiRepeat; tone: "income" | "expense" }) { return <div className={cn("rounded-2xl border p-4", tone === "income" ? "border-emerald-500/20 bg-emerald-500/5" : "border-rose-500/20 bg-rose-500/5")}><div className="flex items-center justify-between"><p className="text-sm text-muted-foreground">{title}</p><Icon aria-hidden="true" className={tone === "income" ? "text-emerald-500" : "text-rose-500"} size={17} /></div><p className={cn("mt-2 font-mono text-xl font-bold", tone === "income" ? "text-emerald-700 dark:text-emerald-400" : "text-rose-700 dark:text-rose-400")}>{formatCLP(value)}</p></div>; }
