"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { usePathname, useRouter } from "next/navigation";
import { FiPlus } from "react-icons/fi";
import type { QuickAddModule } from "@/components/QuickAddDrawer";

// Cada formulario se descarga solo la primera vez que se abre.
const QuickAddDrawer = dynamic(() => import("@/components/QuickAddDrawer"), { ssr: false });
const CajaChileTransactionDrawer = dynamic(() => import("@/app/caja-chile/CajaChileTransactionDrawer"), { ssr: false });
const CajaColombiaTransactionDrawer = dynamic(() => import("@/app/caja-colombia/CajaColombiaTransactionDrawer"), { ssr: false });
const BusetaDrawer = dynamic(() => import("@/components/BusetaDrawer"), { ssr: false });
const PrestamoDrawer = dynamic(() => import("@/components/PrestamoDrawer"), { ssr: false });

type FormModule = Exclude<QuickAddModule, "portafolio">;

/**
 * Botón "+" único. En Inicio pregunta dónde registrar; dentro de un módulo abre
 * directamente su formulario. Se oculta donde el registro tiene su propio flujo
 * (Cuadre de Caja, Portafolio, Inmueble y pantallas de configuración).
 */
const ROUTE_MODULE: Record<string, FormModule | "chooser"> = {
  "/": "chooser",
  "/caja-chile": "caja-chile",
  "/caja-colombia": "caja-colombia",
  "/busetas": "busetas",
  "/prestamos": "prestamos",
};

const LABELS: Record<FormModule | "chooser", string> = {
  chooser: "Registrar un movimiento",
  "caja-chile": "Registrar movimiento en Caja Chile",
  "caja-colombia": "Registrar movimiento en Caja Colombia",
  busetas: "Registrar viaje de buseta",
  prestamos: "Registrar préstamo o abono",
};

export default function GlobalFab() {
  const pathname = usePathname();
  const router = useRouter();
  const [chooserOpen, setChooserOpen] = useState(false);
  const [openModule, setOpenModule] = useState<FormModule | null>(null);
  // Un formulario queda montado después de abrirse para conservar su animación de cierre.
  const [mounted, setMounted] = useState<ReadonlySet<FormModule>>(new Set());

  const target = ROUTE_MODULE[pathname];
  if (!target) return null;

  function openForm(module: FormModule) {
    setMounted((current) => (current.has(module) ? current : new Set(current).add(module)));
    setOpenModule(module);
  }

  function handleSelect(module: QuickAddModule) {
    if (module === "portafolio") {
      router.push("/portafolio");
      return;
    }
    openForm(module);
  }

  const formProps = (module: FormModule) => ({
    open: openModule === module,
    onOpenChange: (open: boolean) => setOpenModule(open ? module : null),
    onSuccess: () => router.refresh(),
  });

  return (
    <>
      <button
        type="button"
        onClick={() => (target === "chooser" ? setChooserOpen(true) : openForm(target))}
        aria-label={LABELS[target]}
        title={LABELS[target]}
        className="fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] right-4 z-40 flex h-12 items-center gap-2 rounded-2xl bg-primary px-4 text-primary-foreground shadow-xl shadow-primary/20 transition-all hover:-translate-y-0.5 hover:brightness-110 active:scale-95 md:bottom-8 md:right-8"
      >
        <FiPlus size={20} aria-hidden="true" />
        <span className="text-sm font-semibold">Agregar</span>
      </button>

      {target === "chooser" && (
        <QuickAddDrawer open={chooserOpen} onOpenChange={setChooserOpen} onSelect={handleSelect} />
      )}
      {mounted.has("caja-chile") && <CajaChileTransactionDrawer {...formProps("caja-chile")} />}
      {mounted.has("caja-colombia") && <CajaColombiaTransactionDrawer {...formProps("caja-colombia")} />}
      {mounted.has("busetas") && <BusetaDrawer {...formProps("busetas")} />}
      {mounted.has("prestamos") && <PrestamoDrawer {...formProps("prestamos")} />}
    </>
  );
}
