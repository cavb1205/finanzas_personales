"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import ThemeToggle from "@/components/ThemeToggle";
import {
  FiActivity,
  FiBarChart2,
  FiBox,
  FiDollarSign,
  FiGlobe,
  FiHome,
  FiLogOut,
  FiTrendingUp,
  FiTruck,
  FiUsers,
  FiX,
} from "react-icons/fi";
import type { IconType } from "react-icons";

type NavItem = {
  href: string;
  label: string;
  description: string;
  icon: IconType;
};

type NavSection = {
  label: string;
  items: NavItem[];
};

const navSections: NavSection[] = [
  {
    label: "Panorama",
    items: [
      { href: "/", label: "Inicio", description: "Vista general", icon: FiHome },
    ],
  },
  {
    label: "Operación diaria",
    items: [
      { href: "/caja-chile", label: "Caja Chile", description: "Ingresos y gastos", icon: FiDollarSign },
      { href: "/caja-colombia", label: "Caja Colombia", description: "Disponible en COP", icon: FiGlobe },
      { href: "/cuadre-caja", label: "Cuadre de Caja", description: "Saldos para prestar", icon: FiBox },
      { href: "/busetas", label: "Busetas", description: "Control de recaudos", icon: FiTruck },
    ],
  },
  {
    label: "Patrimonio y planes",
    items: [
      { href: "/portafolio", label: "Portafolio", description: "Activos e inversiones", icon: FiTrendingUp },
      { href: "/prestamos", label: "Préstamos", description: "Saldos por cobrar", icon: FiUsers },
      { href: "/inmueble", label: "Inmueble", description: "Plan Fortezza", icon: FiBarChart2 },
    ],
  },
];

function isActivePath(pathname: string, href: string) {
  return href === "/"
    ? pathname === "/"
    : pathname === href || pathname.startsWith(`${href}/`);
}

export default function Sidebar() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    function handleToggle() {
      setOpen((previous) => !previous);
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }

    window.addEventListener("toggle-sidebar", handleToggle);
    window.addEventListener("keydown", handleEscape);
    return () => {
      window.removeEventListener("toggle-sidebar", handleToggle);
      window.removeEventListener("keydown", handleEscape);
    };
  }, []);

  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  // Cierra el menú al cambiar de página (también con el botón atrás).
  const [lastPathname, setLastPathname] = useState(pathname);
  if (pathname !== lastPathname) {
    setLastPathname(pathname);
    setOpen(false);
  }

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth", { method: "DELETE" });
    } finally {
      window.location.assign("/login");
    }
  }

  return (
    <>
      {open && (
        <button
          type="button"
          className="fixed inset-0 z-40 cursor-default bg-slate-950/60 backdrop-blur-[2px] md:hidden"
          onClick={() => setOpen(false)}
          aria-label="Cerrar menú"
        />
      )}

      <aside
        id="primary-navigation"
        role="navigation"
        aria-label="Menú principal"
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-[min(19rem,88vw)] flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground shadow-2xl shadow-slate-950/10",
          "transition-transform duration-300 ease-out md:z-40 md:w-72 md:translate-x-0 md:shadow-none",
          open ? "translate-x-0" : "-translate-x-full md:translate-x-0",
        )}
      >
        <div className="flex min-h-[4.5rem] items-center justify-between border-b border-sidebar-border/80 px-5 pt-safe md:pt-0">
          <Link href="/" className="flex items-center gap-3 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-400 text-slate-950 shadow-lg shadow-emerald-950/20">
              <FiActivity size={18} strokeWidth={2.5} aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span className="block text-[1.1rem] font-bold tracking-tight">MiCaja</span>
              <span className="block text-xs font-medium text-sidebar-foreground/60">Control financiero</span>
            </span>
          </Link>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="flex h-11 w-11 items-center justify-center rounded-xl text-sidebar-foreground/70 transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground md:hidden"
            aria-label="Cerrar menú"
          >
            <FiX size={18} aria-hidden="true" />
          </button>
        </div>

        <nav className="mt-4 flex-1 space-y-5 overflow-y-auto px-3 pb-4" aria-label="Secciones de MiCaja">
          {navSections.map((section) => (
            <div key={section.label}>
              <p className="mb-2 px-3 text-xs font-semibold uppercase tracking-[0.12em] text-sidebar-foreground/55">{section.label}</p>
              <div className="space-y-1">
                {section.items.map((item) => {
                  const active = isActivePath(pathname, item.href);
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setOpen(false)}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "group flex min-h-12 items-center gap-3 rounded-xl px-3 py-2.5 outline-none transition-all focus-visible:ring-2 focus-visible:ring-sidebar-ring",
                        active
                          ? "bg-sidebar-primary text-sidebar-primary-foreground shadow-md shadow-sidebar-primary/15"
                          : "text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-foreground",
                      )}
                    >
                      <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors", active ? "bg-black/10" : "bg-sidebar-accent/60 group-hover:bg-sidebar-accent")}>
                        <Icon size={17} strokeWidth={active ? 2.25 : 1.85} aria-hidden="true" />
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold">{item.label}</span>
                        <span className={cn("block truncate text-xs", active ? "opacity-80" : "text-sidebar-foreground/60")}>{item.description}</span>
                      </span>
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="border-t border-sidebar-border/80 px-4 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div className="mb-2 flex items-center justify-between gap-3 px-3">
            <p className="text-sm text-sidebar-foreground/70">Tema claro / oscuro</p>
            <ThemeToggle className="h-11 w-11" />
          </div>
          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            className="flex min-h-11 w-full items-center gap-2 rounded-xl px-3 text-sm font-medium text-sidebar-foreground/70 transition-colors hover:bg-rose-400/10 hover:text-rose-300 disabled:cursor-wait disabled:opacity-60"
          >
            <FiLogOut size={16} aria-hidden="true" />
            {loggingOut ? "Cerrando sesión…" : "Cerrar sesión"}
          </button>
        </div>
      </aside>
    </>
  );
}
