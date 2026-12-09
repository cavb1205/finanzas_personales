"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { BusetaLedgerEntry } from "@/lib/finance/busetas";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { FiMoreVertical, FiEdit2, FiPlus, FiTrash2 } from "react-icons/fi";
import { formatCOP } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { usePagination } from "@/hooks/usePagination";
import PaginationControls from "@/components/PaginationControls";

// El formulario se descarga aparte para no cargarlo con la página.
const BusetaDrawer = dynamic(() => import("@/components/BusetaDrawer"), { ssr: false });

interface Props { entries: BusetaLedgerEntry[]; showNew?: boolean; }
const API = "/api/busetas/entries";

function statusLabel(status: BusetaLedgerEntry["status"]): string {
  return status === "confirmed" ? "Confirmado" : status === "pending_review" ? "Pendiente" : "Rechazado";
}

function EntryActions({ entry, onEdit, onDelete }: { entry: BusetaLedgerEntry; onEdit: () => void; onDelete: () => void }) {
  return (
    <div className="flex items-center gap-1">
      {entry.status === "pending_review" && (
        <Button type="button" variant="outline" size="sm" className="min-h-10 px-3 text-xs" onClick={onEdit}>
          Revisar
        </Button>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger aria-label={`Acciones para ${entry.buseta || "registro"}`} className="flex min-h-11 min-w-11 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
          <FiMoreVertical size={15} />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={onEdit}><FiEdit2 size={13} className="mr-2" />{entry.status === "pending_review" ? "Revisar y confirmar" : "Editar registro"}</DropdownMenuItem>
          <DropdownMenuItem variant="destructive" onClick={onDelete}><FiTrash2 size={13} className="mr-2" />Eliminar</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

export default function BusetasCrud({ entries, showNew = true }: Props) {
  const router = useRouter();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editRow, setEditRow] = useState<BusetaLedgerEntry | undefined>();
  const [deleteRow, setDeleteRow] = useState<BusetaLedgerEntry | undefined>();
  const [deleting, setDeleting] = useState(false);
  const { page, totalPages, paginated, goTo } = usePagination(entries, 15);

  function handleEdit(entry: BusetaLedgerEntry) {
    setEditRow(entry);
    setDrawerOpen(true);
  }

  function handleDrawerClose(open: boolean) {
    setDrawerOpen(open);
    if (!open) setEditRow(undefined);
  }

  async function handleDelete() {
    if (!deleteRow) return;
    setDeleting(true);
    try {
      const response = await fetch(API, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: deleteRow.id, version: deleteRow.version }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body?.error ?? "Error al eliminar");
      toast.success("Registro eliminado");
      setDeleteRow(undefined);
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Error desconocido");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">Los totales solo incluyen registros confirmados.</p>
        {showNew && <Button type="button" className="min-h-11" onClick={() => { setEditRow(undefined); setDrawerOpen(true); }}><FiPlus className="mr-2" />Nuevo viaje</Button>}
      </div>
      <div className="space-y-3 sm:hidden">
        {paginated.map((entry) => (
          <div key={entry.id} className="rounded-xl border border-border bg-card p-4 shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <div><p className="font-mono text-xs text-muted-foreground">{entry.fecha}</p><p className="mt-1 text-sm font-semibold">Buseta {entry.buseta || "—"} <span className="font-normal text-muted-foreground">· Ruta {entry.ruta || "—"}</span></p></div>
              <div className="flex items-center gap-1"><span className={cn("rounded-full px-2 py-1 text-[11px] font-medium", entry.status === "confirmed" ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" : entry.status === "pending_review" ? "bg-amber-500/10 text-amber-700 dark:text-amber-300" : "bg-rose-500/10 text-rose-600 dark:text-rose-400")}>{statusLabel(entry.status)}</span><EntryActions entry={entry} onEdit={() => handleEdit(entry)} onDelete={() => setDeleteRow(entry)} /></div>
            </div>
            <div className="mt-4 grid grid-cols-3 gap-3 border-t border-border/70 pt-3">
              <div><p className="text-[11px] text-muted-foreground">Pasajeros</p><p className="mt-1 font-mono text-sm">{entry.pasajeros || "—"}</p></div>
              <div><p className="text-[11px] text-muted-foreground">Bruto</p><p className="mt-1 font-mono text-sm">{entry.brutoTotal > 0 ? formatCOP(entry.brutoTotal) : "—"}</p></div>
              <div><p className="text-[11px] text-muted-foreground">Gastos</p><p className="mt-1 font-mono text-sm text-rose-400">{formatCOP(entry.totalGastos)}</p></div>
            </div>
            <div className="mt-3 flex items-center justify-between rounded-lg bg-muted/45 px-3 py-2"><span className="text-xs text-muted-foreground">Resultado neto</span><span className={cn("font-mono text-sm font-semibold", entry.netoTotal >= 0 ? "text-emerald-500" : "text-rose-500")}>{formatCOP(entry.netoTotal)}</span></div>
          </div>
        ))}
      </div>
      <div className="hidden overflow-x-auto rounded-lg border border-border sm:block">
        <Table>
          <TableHeader><TableRow><TableHead>Fecha</TableHead><TableHead>Buseta</TableHead><TableHead className="hidden sm:table-cell">Ruta</TableHead><TableHead className="hidden md:table-cell text-right">Pasajeros</TableHead><TableHead className="hidden sm:table-cell text-right">Bruto</TableHead><TableHead className="hidden md:table-cell text-right">ACPM</TableHead><TableHead className="text-right">Gastos</TableHead><TableHead className="text-right">Neto</TableHead><TableHead>Estado</TableHead><TableHead className="w-8" /></TableRow></TableHeader>
          <TableBody>{paginated.map((entry) => <TableRow key={entry.id}>
            <TableCell className="whitespace-nowrap font-mono text-xs text-muted-foreground">{entry.fecha}</TableCell>
            <TableCell className="text-sm">{entry.buseta || "—"}</TableCell>
            <TableCell className="hidden text-sm text-muted-foreground sm:table-cell">{entry.ruta || "—"}</TableCell>
            <TableCell className="hidden text-right font-mono text-sm md:table-cell">{entry.pasajeros || "—"}</TableCell>
            <TableCell className="hidden text-right font-mono text-xs sm:table-cell">{entry.brutoTotal > 0 ? formatCOP(entry.brutoTotal) : "—"}</TableCell>
            <TableCell className="hidden text-right font-mono text-xs text-rose-400 md:table-cell">{entry.acpm > 0 ? formatCOP(entry.acpm) : "—"}</TableCell>
            <TableCell className="text-right font-mono text-xs text-rose-400">{formatCOP(entry.totalGastos)}</TableCell>
            <TableCell className={cn("text-right font-mono text-xs font-medium", entry.netoTotal >= 0 ? "text-emerald-400" : "text-rose-400")}>{formatCOP(entry.netoTotal)}</TableCell>
            <TableCell><span className={cn("whitespace-nowrap rounded-full px-2 py-1 text-[11px] font-medium", entry.status === "confirmed" ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" : entry.status === "pending_review" ? "bg-amber-500/10 text-amber-700 dark:text-amber-300" : "bg-rose-500/10 text-rose-600 dark:text-rose-400")}>{statusLabel(entry.status)}</span></TableCell>
            <TableCell className="p-1"><EntryActions entry={entry} onEdit={() => handleEdit(entry)} onDelete={() => setDeleteRow(entry)} /></TableCell>
          </TableRow>)}</TableBody>
        </Table>
      </div>
      <PaginationControls page={page} totalPages={totalPages} onPage={goTo} totalItems={entries.length} pageSize={15} />
      <BusetaDrawer open={drawerOpen} onOpenChange={handleDrawerClose} editRow={editRow} onSuccess={() => router.refresh()} />
      <Dialog open={Boolean(deleteRow)} onOpenChange={(open) => { if (!open) setDeleteRow(undefined); }} disablePointerDismissal>
        <DialogContent showCloseButton={false}><DialogHeader><DialogTitle>Eliminar registro</DialogTitle><DialogDescription>¿Eliminar el registro de {deleteRow?.buseta || "la operación"} del {deleteRow?.fecha}? Esta acción no se puede deshacer.</DialogDescription></DialogHeader><DialogFooter><Button variant="outline" onClick={() => setDeleteRow(undefined)} disabled={deleting}>Cancelar</Button><Button variant="destructive" onClick={handleDelete} disabled={deleting}>{deleting ? "Eliminando…" : "Eliminar"}</Button></DialogFooter></DialogContent>
      </Dialog>
    </div>
  );
}
