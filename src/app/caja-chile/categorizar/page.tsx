import Link from "next/link";
import { FiArrowLeft, FiCheckCircle } from "react-icons/fi";
import { buttonVariants } from "@/components/ui/button";
import { getCajaChileReviewData } from "@/lib/finance/caja-chile-review";
import CategoryReviewQueue from "./CategoryReviewQueue";

export const dynamic = "force-dynamic";

export default async function CategorizarCajaChilePage() {
  const { groups, categories } = await getCajaChileReviewData();
  const pendingMovements = groups.reduce((total, group) => total + group.movementCount, 0);

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <Link
            href="/caja-chile"
            className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <FiArrowLeft aria-hidden="true" size={16} />
            Volver a Caja Chile
          </Link>
          <h1 className="text-3xl font-bold tracking-tight">Clasificar historial</h1>
          <p className="max-w-2xl text-sm leading-6 text-muted-foreground">
            Cada acción actualiza todos los movimientos con la misma descripción y tipo. Nada cambia hasta que confirmes una categoría.
          </p>
        </div>
        <div className="rounded-2xl border border-primary/30 bg-primary/5 px-4 py-3 text-right">
          <p className="text-2xl font-bold tabular-nums">{pendingMovements}</p>
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">movimientos pendientes</p>
        </div>
      </div>

      {groups.length === 0 ? (
        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-8 text-center">
          <FiCheckCircle aria-hidden="true" className="mx-auto mb-3 text-emerald-500" size={36} />
          <h2 className="text-lg font-semibold">Historial clasificado</h2>
          <p className="mt-1 text-sm text-muted-foreground">No quedan movimientos pendientes de revisión.</p>
          <Link href="/caja-chile" className={buttonVariants({ className: "mt-5" })}>
            Ir a Caja Chile
          </Link>
        </div>
      ) : (
        <CategoryReviewQueue initialGroups={groups} categories={categories} />
      )}
    </div>
  );
}
