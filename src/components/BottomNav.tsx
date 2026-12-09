"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import ThemeToggle from "@/components/ThemeToggle";
import { FiActivity, FiBox, FiDollarSign, FiGlobe, FiGrid, FiHome } from "react-icons/fi";

/** Accesos directos a lo que se usa a diario; el resto vive en "Más". */
const navItems = [
  { href: "/", label: "Inicio", icon: FiHome },
  { href: "/caja-chile", label: "Caja Chile", icon: FiDollarSign },
  { href: "/cuadre-caja", label: "Cuadre", icon: FiBox },
  { href: "/caja-colombia", label: "Colombia", icon: FiGlobe },
];

/** Módulos que se abren desde "Más": se marca activo cuando estás en uno de ellos. */
const moreRoutes = ["/busetas", "/portafolio", "/prestamos", "/inmueble"];

function isActive(href: string, pathname: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

function toggleSidebar() {
  window.dispatchEvent(new CustomEvent("toggle-sidebar"));
}

const itemClass = "relative flex h-full min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl transition-colors active:scale-95";

function ItemContent({ icon: Icon, label, active }: { icon: typeof FiHome; label: string; active: boolean }) {
  return (
    <>
      <span className={cn("flex h-8 w-11 items-center justify-center rounded-xl transition-colors", active ? "bg-primary/10" : "bg-transparent")}>
        <Icon size={20} strokeWidth={active ? 2.4 : 1.9} aria-hidden="true" />
      </span>
      <span className={cn("max-w-full truncate px-0.5 text-xs leading-4", active ? "font-semibold" : "font-medium")}>{label}</span>
    </>
  );
}

export default function BottomNav() {
  const pathname = usePathname();
  const moreActive = moreRoutes.some((route) => isActive(route, pathname));

  return (
    <>
      <header className="fixed inset-x-0 top-0 z-40 border-b border-border/70 bg-background/90 pt-safe backdrop-blur-xl md:hidden">
        <div className="flex h-14 items-center justify-between px-4">
          <Link href="/" className="flex min-h-11 items-center gap-2 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-400 text-slate-950">
              <FiActivity size={15} strokeWidth={2.5} aria-hidden="true" />
            </span>
            <span className="text-base font-bold tracking-tight">MiCaja</span>
          </Link>
          <ThemeToggle className="h-11 w-11 text-muted-foreground hover:bg-muted hover:text-foreground" />
        </div>
      </header>

      <nav
        role="navigation"
        aria-label="Accesos rápidos"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-border/70 bg-background/95 pb-safe backdrop-blur-xl md:hidden"
      >
        <div className="mx-auto flex h-16 max-w-md items-stretch px-1 py-1">
          {navItems.map((item) => {
            const active = isActive(item.href, pathname);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(itemClass, active ? "text-primary" : "text-muted-foreground hover:text-foreground")}
              >
                <ItemContent icon={item.icon} label={item.label} active={active} />
              </Link>
            );
          })}
          <button
            type="button"
            onClick={toggleSidebar}
            aria-label="Más módulos: Busetas, Portafolio, Préstamos, Inmueble"
            aria-controls="primary-navigation"
            className={cn(itemClass, moreActive ? "text-primary" : "text-muted-foreground hover:text-foreground")}
          >
            <ItemContent icon={FiGrid} label="Más" active={moreActive} />
          </button>
        </div>
      </nav>
    </>
  );
}
