import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

/** Ruta histórica: Metas fue reemplazado por el módulo Inmueble. */
export default function MetasPage() {
  redirect("/inmueble");
}
