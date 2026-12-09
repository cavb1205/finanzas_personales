"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { FiPlus } from "react-icons/fi";
import { buttonVariants } from "@/components/ui/button";

// El formulario se descarga aparte para no cargarlo con la página.
const CajaColombiaTransactionDrawer = dynamic(() => import("./CajaColombiaTransactionDrawer"), { ssr: false });

export default function CajaColombiaQuickAction({ variant = "solid", categories }: { variant?: "solid" | "outline"; categories?: ReadonlyArray<{ slug: string; name: string; kind: "income" | "expense" }> }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={buttonVariants({ variant: variant === "solid" ? "default" : "outline", className: "min-h-11 gap-2", size: "sm" })}>
        <FiPlus aria-hidden="true" size={16} />
        Registrar movimiento
      </button>
      <CajaColombiaTransactionDrawer open={open} onOpenChange={setOpen} categories={categories} onSuccess={() => router.refresh()} />
    </>
  );
}
