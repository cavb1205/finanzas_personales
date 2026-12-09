"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { usePathname, useRouter } from "next/navigation";
import { FiPlus } from "react-icons/fi";

const QuickAddDrawer = dynamic(
  () => import("@/components/QuickAddDrawer"),
  { ssr: false }
);

const CajaChileTransactionDrawer = dynamic(
  () => import("@/app/caja-chile/CajaChileTransactionDrawer"),
  { ssr: false }
);

const BusetaDrawer = dynamic(
  () => import("@/components/BusetaDrawer"),
  { ssr: false }
);

export default function GlobalFab() {
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [cajaChileOpen, setCajaChileOpen] = useState(false);
  const [busetasOpen, setBusetasOpen] = useState(false);
  const pathname = usePathname();
  const router = useRouter();
  const isDashboard = pathname === "/";

  const isCajaChile = pathname === "/caja-chile";

  // Every other module exposes its own contextual action (Nuevo viaje, Nueva
  // operación, Registrar pago, etc.). Caja Chile keeps a direct shortcut here
  // because its primary button lives inside the Transacciones tab.
  if (!isDashboard && !isCajaChile) return null;

  return (
    <>
      <button
        onClick={() => (isCajaChile ? setCajaChileOpen(true) : setQuickAddOpen(true))}
        aria-label={isCajaChile ? "Registrar movimiento en Caja Chile" : "Registrar un movimiento"}
        title={isCajaChile ? "Registrar movimiento en Caja Chile" : "Registrar un movimiento"}
        className="fixed bottom-20 right-4 z-40 flex h-12 items-center gap-2 rounded-2xl bg-primary px-4 text-primary-foreground shadow-xl shadow-primary/20 transition-all hover:-translate-y-0.5 hover:brightness-110 active:scale-95 md:bottom-8 md:right-8"
      >
        <FiPlus size={20} aria-hidden="true" />
        <span className="text-sm font-semibold">Agregar</span>
      </button>
      {!isCajaChile && (
        <QuickAddDrawer
          open={quickAddOpen}
          onOpenChange={setQuickAddOpen}
          onSelectCajaChile={() => setCajaChileOpen(true)}
          onSelectBusetas={() => setBusetasOpen(true)}
        />
      )}
      {!isCajaChile && (
        <BusetaDrawer
          open={busetasOpen}
          onOpenChange={setBusetasOpen}
          onSuccess={() => router.refresh()}
        />
      )}
      <CajaChileTransactionDrawer
        open={cajaChileOpen}
        onOpenChange={setCajaChileOpen}
        onSuccess={() => router.refresh()}
      />
    </>
  );
}
