import Link from "next/link";
import { FiArrowLeft } from "react-icons/fi";
import { getCajaChileCategories } from "@/lib/finance/caja-chile-categories";
import CategoryManager from "./CategoryManager";

export const dynamic = "force-dynamic";

export default async function CajaChileCategoriesPage() {
  const categories = await getCajaChileCategories(true);
  return <div className="mx-auto max-w-6xl space-y-7"><div><Link href="/caja-chile" className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"><FiArrowLeft aria-hidden="true" size={16} />Volver a Caja Chile</Link><h1 className="mt-3 text-3xl font-bold tracking-tight">Categorías</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">Define cómo se ordena tu dinero. Desactivar una categoría conserva su historial, pero evita que aparezca en nuevos registros.</p></div><CategoryManager categories={categories} /></div>;
}
