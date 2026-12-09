import { NextRequest, NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";
import { checkAuth, unauthorizedResponse } from "@/lib/auth";
import {
  cajaChileCategoryMutationSchema,
  cajaChileCategorySchema,
  cajaChileIdSchema,
} from "@/lib/schemas";
import {
  createCajaChileCategory,
  getCajaChileCategories,
  setCajaChileCategoryActive,
  updateCajaChileCategory,
} from "@/lib/finance/caja-chile-categories";
import { FINANCE_DATA_CACHE_TAG } from "@/lib/finance";
import { publicErrorMessage } from "@/lib/api-errors";

function revalidate() {
  revalidateTag(FINANCE_DATA_CACHE_TAG, { expire: 0 });
  revalidatePath("/caja-chile");
  revalidatePath("/caja-chile/categorias");
  revalidatePath("/caja-chile/categorizar");
  revalidatePath("/caja-chile/presupuestos");
  revalidatePath("/caja-chile/recurrentes");
  revalidatePath("/resumen");
}

function responseError(error: unknown, defaultMessage: string) {
  return NextResponse.json(
    { error: publicErrorMessage(error, defaultMessage) },
    { status: 422 }
  );
}

/** Active categories for registration flows that are mounted outside Caja Chile's page. */
export async function GET(request: NextRequest) {
  if (!checkAuth(request)) return unauthorizedResponse();
  try {
    const categories = await getCajaChileCategories();
    return NextResponse.json({ categories });
  } catch (error) {
    return responseError(error, "No fue posible cargar las categorías");
  }
}

export async function POST(request: NextRequest) {
  if (!checkAuth(request)) return unauthorizedResponse();
  const parsed = cajaChileCategorySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 422 });
  try {
    const category = await createCajaChileCategory(parsed.data);
    revalidate();
    return NextResponse.json({ ok: true, category }, { status: 201 });
  } catch (error) {
    return responseError(error, "No fue posible crear la categoría");
  }
}

export async function PUT(request: NextRequest) {
  if (!checkAuth(request)) return unauthorizedResponse();
  const parsed = cajaChileCategoryMutationSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 422 });
  try {
    const { id, ...input } = parsed.data;
    const category = await updateCajaChileCategory(id, input);
    revalidate();
    return NextResponse.json({ ok: true, category });
  } catch (error) {
    return responseError(error, "No fue posible actualizar la categoría");
  }
}

export async function PATCH(request: NextRequest) {
  if (!checkAuth(request)) return unauthorizedResponse();
  const body = await request.json().catch(() => null);
  const parsed = cajaChileIdSchema.extend({ isActive: z.boolean() }).safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 422 });
  try {
    await setCajaChileCategoryActive(parsed.data.id, parsed.data.isActive);
    revalidate();
    return NextResponse.json({ ok: true });
  } catch (error) {
    return responseError(error, "No fue posible actualizar la categoría");
  }
}
