"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import TransactionTable from "@/components/TransactionTable";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { FiPlus } from "react-icons/fi";
import type { Transaction } from "@/lib/sheets";
import type { CajaChileCategory } from "@/lib/finance/caja-chile-categories";
import { rowFingerprint } from "@/lib/utils";

// El formulario se descarga aparte para no cargarlo con la página.
const CajaChileTransactionDrawer = dynamic(() => import("./CajaChileTransactionDrawer"), { ssr: false });

interface Props {
  transactions: Transaction[];
  currency: "CLP" | "COP";
  categories?: CajaChileCategory[];
}

const API = "/api/transactions/caja-chile";

function txFingerprint(t: Transaction): string {
  return rowFingerprint(t.rawRow ?? [
    t.fecha,
    t.categoria,
    t.descripcion,
    t.ingreso > 0 ? String(t.ingreso) : "",
    t.gasto > 0 ? String(t.gasto) : "",
  ]);
}

export default function CajaChileCrud({ transactions, currency, categories }: Props) {
  const router = useRouter();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editTx, setEditTx] = useState<Transaction | undefined>();
  const [deleteTx, setDeleteTx] = useState<Transaction | undefined>();
  const [deleting, setDeleting] = useState(false);

  function handleEdit(tx: Transaction) {
    setEditTx(tx);
    setDrawerOpen(true);
  }

  function handleDrawerClose(open: boolean) {
    setDrawerOpen(open);
    if (!open) setEditTx(undefined);
  }

  async function handleDelete() {
    if (!deleteTx || deleteTx.rowIndex === undefined) return;
    setDeleting(true);
    try {
      const res = await fetch(API, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rowIndex: deleteTx.rowIndex,
          fingerprint: txFingerprint(deleteTx),
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.error ?? "Error al eliminar");
      }
      toast.success("Transacción eliminada");
      setDeleteTx(undefined);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Error desconocido");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Transacciones</h2>
        <div className="flex items-center gap-2">
          <Button onClick={() => setDrawerOpen(true)} className="min-h-10">
            <FiPlus aria-hidden="true" className="mr-2" size={16} />
            Registrar
          </Button>
        </div>
      </div>

      <TransactionTable
        transactions={transactions}
        currency={currency}
        onEdit={handleEdit}
        onDelete={(tx) => setDeleteTx(tx)}
      />

      <CajaChileTransactionDrawer
        open={drawerOpen}
        onOpenChange={handleDrawerClose}
        editRow={editTx ? { ...editTx, rowIndex: editTx.rowIndex ?? 0 } : undefined}
        categories={categories}
        onSuccess={() => router.refresh()}
      />

      {/* Delete confirmation dialog */}
      <Dialog open={Boolean(deleteTx)} onOpenChange={(open) => { if (!open) setDeleteTx(undefined); }} disablePointerDismissal>
        <DialogContent showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>Eliminar transacción</DialogTitle>
            <DialogDescription>
              ¿Eliminar &ldquo;{deleteTx?.descripcion}&rdquo;? Esta acción no se puede deshacer.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTx(undefined)} disabled={deleting}>
              Cancelar
            </Button>
            <Button variant="destructive" onClick={handleDelete} disabled={deleting}>
              {deleting ? "Eliminando..." : "Eliminar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
