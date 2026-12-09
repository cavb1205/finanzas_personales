"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import Sidebar from "@/components/Sidebar";
import BottomNav from "@/components/BottomNav";
import GlobalFab from "@/components/GlobalFab";

export default function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  if (pathname === "/login") {
    return <main className="min-h-screen">{children}</main>;
  }

  return (
    <>
      <a
        href="#main-content"
        className="sr-only fixed left-4 top-4 z-[60] rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground focus:not-sr-only"
      >
        Saltar al contenido
      </a>
      <Sidebar />
      {/* En móvil se reserva espacio para la cabecera, la barra inferior, el botón "+"
          y las zonas seguras del iPhone (notch y barra de inicio). */}
      <main id="main-content" className="min-h-screen pb-[calc(9rem+env(safe-area-inset-bottom))] md:ml-72 md:pb-0">
        <div className="mx-auto w-full max-w-[1600px] p-4 pt-[calc(4.5rem+env(safe-area-inset-top))] md:p-8 md:pt-8">{children}</div>
      </main>
      <BottomNav />
      <GlobalFab />
    </>
  );
}
