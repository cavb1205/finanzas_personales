"use client";

import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { FiEdit2, FiMoreVertical, FiPlus, FiTrash2 } from "react-icons/fi";
import type { LoanEntry, LoanPersonOption, LoanPersonSummary } from "@/lib/loans/types";
import { formatCOP } from "@/lib/format";
import { rowFingerprint } from "@/lib/utils";
import EmptyState from "@/components/EmptyState";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";

// El formulario se descarga aparte para no cargarlo con la página.
const PrestamoDrawer = dynamic(() => import("@/components/PrestamoDrawer"), { ssr: false });

interface Props {
  movimientos: LoanEntry[];
  resumen: LoanPersonSummary[];
}

const API = "/api/transactions/prestamos";

function fingerprint(entry: LoanEntry): string {
  return rowFingerprint(entry.rawRow ?? [entry.fecha, entry.persona, entry.direction, entry.entryType, String(entry.monto), entry.observaciones]);
}

function relationLabel(direction: LoanEntry["direction"]): string {
  return direction === "receivable" ? "Me deben" : "Yo debo";
}

function typeLabel(entryType: LoanEntry["entryType"]): string {
  return entryType === "loan" ? "Préstamo" : "Abono";
}

export default function PrestamosCrud({ movimientos, resumen }: Props) {
  const router = useRouter();
  const [filter, setFilter] = useState("all");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editEntry, setEditEntry] = useState<LoanEntry | undefined>();
  const [deleteEntry, setDeleteEntry] = useState<LoanEntry | undefined>();
  const [deleting, setDeleting] = useState(false);
  const people = useMemo<LoanPersonOption[]>(() => Array.from(
    new Map(resumen.map((item) => [item.personId, { id: item.personId, name: item.persona }])).values(),
  ).sort((left, right) => left.name.localeCompare(right.name, "es")), [resumen]);
  const relationFilters = useMemo(() => Array.from(new Set(resumen.map((item) => `${item.persona}::${item.direction}`))), [resumen]);
  const filtered = useMemo(() => filter === "all" ? movimientos : movimientos.filter((entry) => `${entry.persona}::${entry.direction}` === filter), [movimientos, filter]);

  function openNew() {
    setEditEntry(undefined);
    setDrawerOpen(true);
  }

  function handleEdit(entry: LoanEntry) {
    setEditEntry(entry);
    setDrawerOpen(true);
  }

  function handleDrawerClose(open: boolean) {
    setDrawerOpen(open);
    if (!open) setEditEntry(undefined);
  }

  async function handleDelete() {
    if (!deleteEntry) return;
    setDeleting(true);
    try {
      const response = await fetch(API, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: deleteEntry.id, fingerprint: fingerprint(deleteEntry) }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body?.error ?? "No fue posible eliminar el movimiento");
      }
      toast.success("Movimiento eliminado");
      setDeleteEntry(undefined);
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Error desconocido");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">Actividad</p><h2 className="mt-1 text-lg font-semibold">Movimientos de préstamos</h2><p className="mt-1 text-sm text-muted-foreground">{filtered.length} movimiento{filtered.length === 1 ? "" : "s"} · sin intereses ni fechas de vencimiento</p></div>
        <div className="flex items-center gap-2">
          <Select value={filter} onValueChange={(value) => value && setFilter(value)}>
            <SelectTrigger className="h-10 w-44"><SelectValue placeholder="Filtrar" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas las personas</SelectItem>
              {relationFilters.map((key) => { const [name, direction] = key.split("::"); return <SelectItem key={key} value={key}>{name} · {relationLabel(direction as LoanEntry["direction"])}</SelectItem>; })}
            </SelectContent>
          </Select>
          <Button type="button" onClick={openNew} className="min-h-10 gap-2"><FiPlus aria-hidden="true" size={15} /><span className="hidden sm:inline">Nuevo</span></Button>
        </div>
      </div>

      {filtered.length === 0 ? <EmptyState title="Sin movimientos" description="Registra un préstamo o un abono para comenzar." /> : (
        <>
          <div className="space-y-3 sm:hidden">
            {filtered.map((entry) => <article key={entry.id} className="rounded-2xl border bg-card p-4 shadow-sm"><div className="flex items-start justify-between gap-3"><div><p className="font-semibold">{entry.persona}</p><p className="mt-1 text-xs text-muted-foreground">{entry.fecha} · {relationLabel(entry.direction)}</p></div><DropdownMenu><DropdownMenuTrigger aria-label={`Acciones para ${entry.persona}`} className="flex size-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted"><FiMoreVertical size={16} /></DropdownMenuTrigger><DropdownMenuContent align="end"><DropdownMenuItem onClick={() => handleEdit(entry)}><FiEdit2 size={13} className="mr-2" />Editar</DropdownMenuItem><DropdownMenuItem variant="destructive" onClick={() => setDeleteEntry(entry)}><FiTrash2 size={13} className="mr-2" />Eliminar</DropdownMenuItem></DropdownMenuContent></DropdownMenu></div><div className="mt-4 flex items-end justify-between gap-3"><div><Badge variant="outline" className={cn("text-xs", entry.entryType === "loan" ? "border-rose-500/30 text-rose-600 dark:text-rose-300" : "border-emerald-500/30 text-emerald-600 dark:text-emerald-300")}>{typeLabel(entry.entryType)}</Badge>{entry.observaciones && <p className="mt-2 text-xs text-muted-foreground">{entry.observaciones}</p>}</div><p className={cn("font-mono text-lg font-bold", entry.entryType === "loan" ? "text-rose-600 dark:text-rose-300" : "text-emerald-600 dark:text-emerald-300")}>{entry.entryType === "loan" ? "+" : "−"}{formatCOP(entry.monto)}</p></div></article>)}
          </div>
          <div className="hidden overflow-x-auto rounded-2xl border sm:block">
            <Table>
              <TableHeader><TableRow><TableHead>Fecha</TableHead><TableHead>Persona</TableHead><TableHead>Relación</TableHead><TableHead>Tipo</TableHead><TableHead className="text-right">Monto</TableHead><TableHead>Nota</TableHead><TableHead className="w-10" /></TableRow></TableHeader>
              <TableBody>{filtered.map((entry) => <TableRow key={entry.id}><TableCell className="whitespace-nowrap font-mono text-xs text-muted-foreground">{entry.fecha}</TableCell><TableCell className="font-medium">{entry.persona}</TableCell><TableCell><Badge variant="outline" className="text-xs">{relationLabel(entry.direction)}</Badge></TableCell><TableCell><Badge variant="outline" className={cn("text-xs", entry.entryType === "loan" ? "border-rose-500/30 text-rose-600 dark:text-rose-300" : "border-emerald-500/30 text-emerald-600 dark:text-emerald-300")}>{typeLabel(entry.entryType)}</Badge></TableCell><TableCell className={cn("text-right font-mono text-xs font-semibold", entry.entryType === "loan" ? "text-rose-600 dark:text-rose-300" : "text-emerald-600 dark:text-emerald-300")}>{entry.entryType === "loan" ? "+" : "−"}{formatCOP(entry.monto)}</TableCell><TableCell className="max-w-64 truncate text-xs text-muted-foreground">{entry.observaciones || "—"}</TableCell><TableCell className="p-1"><DropdownMenu><DropdownMenuTrigger aria-label={`Acciones para ${entry.persona}`} className="flex size-8 items-center justify-center rounded hover:bg-muted"><FiMoreVertical size={14} /></DropdownMenuTrigger><DropdownMenuContent align="end"><DropdownMenuItem onClick={() => handleEdit(entry)}><FiEdit2 size={13} className="mr-2" />Editar</DropdownMenuItem><DropdownMenuItem variant="destructive" onClick={() => setDeleteEntry(entry)}><FiTrash2 size={13} className="mr-2" />Eliminar</DropdownMenuItem></DropdownMenuContent></DropdownMenu></TableCell></TableRow>)}</TableBody>
            </Table>
          </div>
        </>
      )}

      <PrestamoDrawer open={drawerOpen} onOpenChange={handleDrawerClose} editRow={editEntry} people={people} onSuccess={() => router.refresh()} />

      <Dialog open={Boolean(deleteEntry)} onOpenChange={(open) => { if (!open) setDeleteEntry(undefined); }} disablePointerDismissal>
        <DialogContent showCloseButton={false}><DialogHeader><DialogTitle>Eliminar movimiento</DialogTitle><DialogDescription>¿Eliminar {deleteEntry ? typeLabel(deleteEntry.entryType).toLowerCase() : "movimiento"} de {deleteEntry?.persona} por {deleteEntry ? formatCOP(deleteEntry.monto) : ""}? Esta acción no se puede deshacer.</DialogDescription></DialogHeader><DialogFooter><Button variant="outline" onClick={() => setDeleteEntry(undefined)} disabled={deleting}>Cancelar</Button><Button variant="destructive" onClick={handleDelete} disabled={deleting}>{deleting ? "Eliminando…" : "Eliminar"}</Button></DialogFooter></DialogContent>
      </Dialog>
    </div>
  );
}
