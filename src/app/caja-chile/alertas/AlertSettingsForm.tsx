"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { FiSave } from "react-icons/fi";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DEFAULT_ALERT_SETTINGS, type CajaChileAlertSettings } from "@/lib/finance/caja-chile-alert-defaults";

type Draft = {
  budgetAlertEnabled: boolean;
  budgetThresholdPct: string;
  deficitAlertEnabled: boolean;
  unusualSpendEnabled: boolean;
  unusualSpendThresholdPct: string;
  recurringAlertEnabled: boolean;
};

function toDraft(settings: CajaChileAlertSettings): Draft {
  return { ...settings, budgetThresholdPct: String(settings.budgetThresholdPct), unusualSpendThresholdPct: String(settings.unusualSpendThresholdPct) };
}

function Toggle({ id, checked, onChange, title, description }: { id: string; checked: boolean; onChange: (value: boolean) => void; title: string; description: string }) {
  return (
    <label htmlFor={id} className="flex min-h-11 cursor-pointer items-start gap-3">
      <input id={id} type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} className="mt-1 size-5 shrink-0 accent-primary" />
      <span>
        <span className="block text-sm font-semibold">{title}</span>
        <span className="mt-0.5 block text-xs leading-5 text-muted-foreground">{description}</span>
      </span>
    </label>
  );
}

function Threshold({ id, label, suffix, value, onChange, min, max, disabled }: { id: string; label: string; suffix: string; value: string; onChange: (value: string) => void; min: number; max: number; disabled: boolean }) {
  return (
    <div className="ml-8 mt-3">
      <label htmlFor={id} className="text-xs font-medium text-muted-foreground">{label}</label>
      <div className="mt-1 flex items-center gap-2">
        <Input id={id} type="number" inputMode="numeric" min={min} max={max} step={1} value={value} disabled={disabled} onChange={(event) => onChange(event.target.value)} className="h-11 w-24 font-mono" />
        <span className="text-sm text-muted-foreground">{suffix}</span>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">Entre {min} y {max}.</p>
    </div>
  );
}

export default function AlertSettingsForm({ initial }: { initial: CajaChileAlertSettings }) {
  const router = useRouter();
  const [draft, setDraft] = useState<Draft>(() => toDraft(initial));
  const [isSaving, setIsSaving] = useState(false);
  const patch = (changes: Partial<Draft>) => setDraft((current) => ({ ...current, ...changes }));

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const payload = {
      ...draft,
      budgetThresholdPct: Number(draft.budgetThresholdPct),
      unusualSpendThresholdPct: Number(draft.unusualSpendThresholdPct),
    };
    if (!Number.isInteger(payload.budgetThresholdPct) || payload.budgetThresholdPct < 50 || payload.budgetThresholdPct > 99) {
      toast.error("El aviso de presupuesto debe estar entre 50% y 99%.");
      return;
    }
    if (!Number.isInteger(payload.unusualSpendThresholdPct) || payload.unusualSpendThresholdPct < 10 || payload.unusualSpendThresholdPct > 200) {
      toast.error("El gasto inusual debe estar entre 10% y 200%.");
      return;
    }
    setIsSaving(true);
    try {
      const response = await fetch("/api/transactions/caja-chile/alert-settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(typeof result?.error === "string" ? result.error : "No se pudieron guardar las alertas");
      toast.success("Alertas guardadas");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudieron guardar las alertas");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <form onSubmit={save} className="space-y-5">
      <section className="space-y-6 rounded-3xl border bg-card p-5 shadow-sm sm:p-6">
        <div>
          <Toggle id="alert-budget" checked={draft.budgetAlertEnabled} onChange={(value) => patch({ budgetAlertEnabled: value })} title="Presupuesto por categoría" description="Te avisa cuando una categoría se acerca a su límite mensual." />
          <Threshold id="alert-budget-threshold" label="Avisar desde el" suffix="% del límite" value={draft.budgetThresholdPct} onChange={(value) => patch({ budgetThresholdPct: value })} min={50} max={99} disabled={!draft.budgetAlertEnabled} />
        </div>
        <div>
          <Toggle id="alert-unusual" checked={draft.unusualSpendEnabled} onChange={(value) => patch({ unusualSpendEnabled: value })} title="Gasto inusual" description="Compara el último mes con el promedio de los anteriores." />
          <Threshold id="alert-unusual-threshold" label="Avisar si supera el promedio en" suffix="%" value={draft.unusualSpendThresholdPct} onChange={(value) => patch({ unusualSpendThresholdPct: value })} min={10} max={200} disabled={!draft.unusualSpendEnabled} />
        </div>
        <Toggle id="alert-deficit" checked={draft.deficitAlertEnabled} onChange={(value) => patch({ deficitAlertEnabled: value })} title="Flujo en déficit" description="Te avisa cuando los gastos del periodo superan los ingresos." />
        <Toggle id="alert-recurring" checked={draft.recurringAlertEnabled} onChange={(value) => patch({ recurringAlertEnabled: value })} title="Movimientos recurrentes por registrar" description="Te recuerda las plantillas cuya fecha ya llegó y siguen sin confirmar." />
      </section>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={isSaving} className="min-h-11">
          <FiSave aria-hidden="true" className="mr-2" size={16} />
          {isSaving ? "Guardando…" : "Guardar alertas"}
        </Button>
        <Button type="button" variant="outline" className="min-h-11" disabled={isSaving} onClick={() => setDraft(toDraft(DEFAULT_ALERT_SETTINGS))}>
          Restaurar valores iniciales
        </Button>
      </div>
    </form>
  );
}
