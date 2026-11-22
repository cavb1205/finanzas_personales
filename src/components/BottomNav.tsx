"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import ThemeToggle from "@/components/ThemeToggle";
import {
  FiActivity,
  FiDollarSign,
  FiHome,
  FiMenu,
  FiTruck,
  FiTrendingUp,
} from "react-icons/fi";

const navItems = [
  { href: "/", label: "Inicio", icon: FiHome },
  { href: "/caja-chile", label: "Caja", icon: FiDollarSign },
  { href: "/busetas", label: "Busetas", icon: FiTruck },
  { href: "/portafolio", label: "Portafolio", icon: FiTrendingUp },
];

function isActive(href: string, pathname: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

function toggleSidebar() {
  window.dispatchEvent(new CustomEvent("toggle-sidebar"));
}

export default function BottomNav() {
  const pathname = usePathname();

  return (
    <>
      <header className="fixed inset-x-0 top-0 z-40 flex h-14 items-center justify-between border-b border-border/70 bg-background/88 px-4 backdrop-blur-xl md:hidden">
        <button
          type="button"
          onClick={toggleSidebar}
          aria-label="Abrir menú de navegación"
          aria-controls="primary-navigation"
          className="flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-card text-muted-foreground shadow-sm transition-colors hover:bg-muted hover:text-foreground active:scale-95"
        >
          <FiMenu size={18} aria-hidden="true" />
        </button>
        <Link href="/" className="flex items-center gap-2 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-400 text-slate-950">
            <FiActivity size={14} strokeWidth={2.5} aria-hidden="true" />
          </span>
          <span className="text-sm font-bold tracking-tight">MiCaja</span>
        </Link>
        <ThemeToggle className="text-muted-foreground hover:bg-muted hover:text-foreground" />
      </header>

      <nav
        role="navigation"
        aria-label="Accesos rápidos"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-border/70 bg-background/90 backdrop-blur-xl md:hidden"
      >
        <div className="mx-auto flex h-16 max-w-md items-center justify-around px-1 pb-safe">
          {navItems.map((item) => {
            const active = isActive(item.href, pathname);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-label={item.label}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex h-full w-20 flex-col items-center justify-center gap-0.5 rounded-xl transition-colors active:scale-95",
                  active ? "text-primary" : "text-muted-foreground hover:text-foreground",
                )}
              >
                <span className={cn("flex h-8 w-10 items-center justify-center rounded-xl transition-colors", active ? "bg-primary/10" : "bg-transparent")}>
                  <Icon size={active ? 21 : 19} strokeWidth={active ? 2.4 : 1.8} aria-hidden="true" />
                </span>
                <span className={cn("text-[0.62rem] font-medium tracking-tight", active ? "font-semibold" : "text-muted-foreground/75")}>{item.label}</span>
                {active && <span className="absolute bottom-1 h-1 w-1 rounded-full bg-primary" aria-hidden="true" />}
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
