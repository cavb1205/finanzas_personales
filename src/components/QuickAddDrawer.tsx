"use client";

import { FiDollarSign, FiGlobe, FiTrendingUp, FiTruck, FiUsers, FiChevronRight } from "react-icons/fi";
import type { IconType } from "react-icons";
import { Drawer, DrawerContent, DrawerDescription, DrawerFooter, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { Button } from "@/components/ui/button";

/**
 * Selector del botón "+" en Inicio. No contiene formularios propios: cada
 * opción abre el mismo formulario que usa su módulo, para que los datos, las
 * categorías y las validaciones sean siempre las mismas.
 */
export type QuickAddModule = "caja-chile" | "caja-colombia" | "prestamos" | "busetas" | "portafolio";

const MODULES: { id: QuickAddModule; label: string; detail: string; icon: IconType; color: string }[] = [
  { id: "caja-chile", label: "Caja Chile", detail: "Ingreso o gasto en pesos chilenos (CLP)", icon: FiDollarSign, color: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" },
  { id: "caja-colombia", label: "Caja Colombia", detail: "Ingreso o gasto en pesos colombianos (COP)", icon: FiGlobe, color: "bg-sky-500/10 text-sky-600 dark:text-sky-400" },
  { id: "busetas", label: "Busetas", detail: "Viaje del día: pasajeros, tarifa y gastos", icon: FiTruck, color: "bg-amber-500/10 text-amber-600 dark:text-amber-400" },
  { id: "prestamos", label: "Préstamos", detail: "Dinero prestado o abono recibido (COP)", icon: FiUsers, color: "bg-violet-500/10 text-violet-600 dark:text-violet-400" },
  { id: "portafolio", label: "Portafolio", detail: "Compra o venta de inversiones (USD)", icon: FiTrendingUp, color: "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400" },
];

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (module: QuickAddModule) => void;
}

export default function QuickAddDrawer({ open, onOpenChange, onSelect }: Props) {
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle>¿Qué quieres registrar?</DrawerTitle>
          <DrawerDescription>Elige dónde va el movimiento. Cada moneda se guarda por separado.</DrawerDescription>
        </DrawerHeader>
        <div className="space-y-2 overflow-y-auto px-4 pb-2">
          {MODULES.map(({ id, label, detail, icon: Icon, color }) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                onOpenChange(false);
                onSelect(id);
              }}
              className="flex min-h-16 w-full items-center gap-3 rounded-xl border border-border p-3 text-left transition-colors hover:bg-muted/50 active:scale-[0.99]"
            >
              <span className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${color}`}>
                <Icon size={19} aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">{label}</span>
                <span className="block text-xs text-muted-foreground">{detail}</span>
              </span>
              <FiChevronRight aria-hidden="true" className="shrink-0 text-muted-foreground" />
            </button>
          ))}
        </div>
        <DrawerFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} className="min-h-11 w-full">
            Cancelar
          </Button>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}
