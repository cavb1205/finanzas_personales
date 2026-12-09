import { NextRequest, NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { constantTimeEquals } from "@/lib/session";
import { SHEETS_CACHE_TAG } from "@/lib/sheets";

const REVALIDATABLE_PATHS = [
  "/",
  "/caja-chile",
  "/caja-colombia",
  "/prestamos",
  "/busetas",
  "/portafolio",
  "/inmueble",
  "/cuadre-caja",
] as const;

/**
 * Usa MICAJA_REVALIDATE_TOKEN (mínimo 32 caracteres), independiente de la clave
 * de acceso web, para que los scripts o n8n nunca manejen esa clave.
 */
function revalidateTokenMatches(token: string | null): boolean {
  const expected = process.env.MICAJA_REVALIDATE_TOKEN;
  if (!expected || expected.length < 32 || !token) return false;
  return constantTimeEquals(token, expected);
}

export async function POST(request: NextRequest) {
  try {
    const authHeader = request.headers.get("authorization");
    const token = authHeader?.startsWith("Bearer ")
      ? authHeader.slice(7)
      : null;

    if (!revalidateTokenMatches(token)) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const path: string | undefined = body.path;

    if (path) {
      if (!REVALIDATABLE_PATHS.includes(path as (typeof REVALIDATABLE_PATHS)[number])) {
        return NextResponse.json(
          { error: "Ruta no válida", valid: REVALIDATABLE_PATHS },
          { status: 400 }
        );
      }
      revalidateTag(SHEETS_CACHE_TAG, { expire: 0 });
      revalidatePath(path);
      return NextResponse.json({ revalidated: [path] });
    }

    // No path specified — revalidate all
    revalidateTag(SHEETS_CACHE_TAG, { expire: 0 });
    for (const p of REVALIDATABLE_PATHS) {
      revalidatePath(p);
    }
    return NextResponse.json({ revalidated: [...REVALIDATABLE_PATHS] });
  } catch {
    return NextResponse.json({ error: "Error interno" }, { status: 500 });
  }
}
