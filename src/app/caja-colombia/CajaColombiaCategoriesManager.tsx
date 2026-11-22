"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm, useWatch, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { FiEdit2, FiPlus, FiPower, FiX } from "react-icons/fi";
import { toast } from "sonner";
import type { CajaColombiaCategory } from "@/lib/finance/caja-colombia-categories";
import { cajaColombiaCategorySchema } from "@/lib/schemas";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type FormValues = z.infer<typeof cajaColombiaCategorySchema>;
type CategoryFormValues = Omit<FormValues, "slug"> & { slug?: string };

const formSchema = cajaColombiaCategorySchema.extend({ slug: z.string().optional() });

function slugify(value: string): string {
  return value.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
}

export default function CajaColombiaCategoriesManager({ categories }: { categories: CajaColombiaCategory[] }) {
  const router = useRouter();
  const [editing, setEditing] = useState<CajaColombiaCategory | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const { register, handleSubmit, reset, setValue, control, formState: { errors } } = useForm<CategoryFormValues>({
    resolver: zodResolver(formSchema) as Resolver<CategoryFormValues>,
    defaultValues: { slug: "", name: "", entryKind: "expense", groupName: "Gastos", moneyScope: "personal", isActive: true },
  });
  const entryKind = useWatch({ control, name: "entryKind", defaultValue: "expense" });

  function createNew() {
    setEditing(null);
    reset({ slug: "", name: "", entryKind: "expense", groupName: "Gastos", moneyScope: "personal", isActive: true });
    setFormOpen(true);
  }

  function edit(category: CajaColombiaCategory) {
    setEditing(category);
    reset({ slug: category.slug, name: category.name, entryKind: category.entryKind, groupName: category.groupName, moneyScope: category.moneyScope, isActive: category.isActive });
    setFormOpen(true);
  }

  async function submit(data: CategoryFormValues) {
    setSaving(true);
    try {
      const payload = { ...data, slug: data.slug?.trim() || slugify(data.name) };
      const response = await fetch("/api/transactions/caja-colombia/categories", {
        method: editing ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editing ? { ...payload, id: editing.id } : payload),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(typeof body?.error === "string" ? body.error : "No fue posible guardar la categoría");
      }
      toast.success(editing ? "Categoría actualizada" : "Categoría creada");
      setFormOpen(false);
      setEditing(null);
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Error desconocido");
    } finally {
      setSaving(false);
    }
  }

  async function toggle(category: CajaColombiaCategory) {
    try {
      const response = await fetch("/api/transactions/caja-colombia/categories", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: category.id, isActive: !category.isActive }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(typeof body?.error === "string" ? body.error : "No fue posible cambiar el estado");
      }
      toast.success(category.isActive ? "Categoría desactivada" : "Categoría activada");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Error desconocido");
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">Configuración</p><h2 className="mt-1 text-lg font-semibold">Categorías de Caja Colombia</h2><p className="mt-1 text-sm text-muted-foreground">Crea categorías que luego aparecerán en el formulario de ingresos y egresos.</p></div>
        {!formOpen && <Button type="button" onClick={createNew} className="min-h-10 gap-2"><FiPlus aria-hidden="true" size={15} />Nueva categoría</Button>}
      </div>

      {formOpen && (
        <form onSubmit={handleSubmit(submit)} className="rounded-2xl border border-sky-500/20 bg-sky-500/[0.04] p-4 sm:p-5">
          <div className="mb-4 flex items-center justify-between gap-3"><div><p className="text-sm font-semibold">{editing ? "Editar categoría" : "Nueva categoría"}</p><p className="mt-1 text-xs text-muted-foreground">El código se genera automáticamente si lo dejas vacío.</p></div><button type="button" aria-label="Cerrar formulario" onClick={() => setFormOpen(false)} className="flex size-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted"><FiX size={17} /></button></div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1"><label className="text-sm font-medium">Nombre</label><Input placeholder="Ej: Medicamentos" {...register("name")} />{errors.name && <p className="text-xs text-rose-500">{errors.name.message}</p>}</div>
            <div className="space-y-1"><label className="text-sm font-medium">Grupo</label><Input placeholder="Ej: Salud" {...register("groupName")} />{errors.groupName && <p className="text-xs text-rose-500">{errors.groupName.message}</p>}</div>
            <div className="space-y-1"><label className="text-sm font-medium">Tipo</label><div className="grid grid-cols-2 gap-2">{(["income", "expense"] as const).map((kind) => <button key={kind} type="button" onClick={() => setValue("entryKind", kind, { shouldValidate: true })} className={cn("min-h-10 rounded-lg border text-sm font-semibold", entryKind === kind ? kind === "income" ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" : "border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300" : "border-input hover:bg-muted")}>{kind === "income" ? "Ingreso" : "Egreso"}</button>)}</div></div>
            <div className="space-y-1"><label className="text-sm font-medium">Ámbito</label><select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" {...register("moneyScope")}><option value="personal">Personal</option><option value="work">Trabajo</option><option value="shared">Compartido</option></select></div>
            <div className="space-y-1 sm:col-span-2"><label className="text-sm font-medium">Código interno <span className="font-normal text-muted-foreground">(opcional)</span></label><Input placeholder="se-genera-automaticamente" {...register("slug")} />{errors.slug && <p className="text-xs text-rose-500">{errors.slug.message}</p>}</div>
          </div>
          <div className="mt-4 flex flex-wrap justify-end gap-2"><Button type="button" variant="outline" onClick={() => setFormOpen(false)}>Cancelar</Button><Button type="submit" disabled={saving}>{saving ? "Guardando…" : editing ? "Guardar cambios" : "Crear categoría"}</Button></div>
        </form>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        {categories.length === 0 ? <p className="rounded-xl border border-dashed p-5 text-sm text-muted-foreground">No hay categorías cargadas. Activa PostgreSQL para administrar las categorías.</p> : categories.map((category) => (
          <article key={category.id} className={cn("rounded-2xl border p-4", category.isActive ? "bg-card" : "bg-muted/30 opacity-70")}>
            <div className="flex items-start justify-between gap-3"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h3 className="truncate text-sm font-semibold">{category.name}</h3><span className={cn("rounded-full border px-2 py-0.5 text-[11px] font-medium", category.entryKind === "income" ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" : "border-rose-500/20 bg-rose-500/10 text-rose-700 dark:text-rose-300")}>{category.entryKind === "income" ? "Ingreso" : "Egreso"}</span></div><p className="mt-1 text-xs text-muted-foreground">{category.groupName} · {category.movementCount} movimiento{category.movementCount === 1 ? "" : "s"}</p></div><span className={cn("rounded-full px-2 py-1 text-[11px] font-medium", category.isActive ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" : "bg-muted text-muted-foreground")}>{category.isActive ? "Activa" : "Inactiva"}</span></div>
            <div className="mt-4 flex items-center justify-end gap-2"><button type="button" onClick={() => edit(category)} className={buttonVariants({ variant: "outline", size: "sm", className: "min-h-9 gap-1.5" })}><FiEdit2 aria-hidden="true" size={13} />Editar</button><button type="button" onClick={() => toggle(category)} className={buttonVariants({ variant: "ghost", size: "sm", className: "min-h-9 gap-1.5" })}><FiPower aria-hidden="true" size={13} />{category.isActive ? "Desactivar" : "Activar"}</button></div>
          </article>
        ))}
      </div>
    </div>
  );
}

