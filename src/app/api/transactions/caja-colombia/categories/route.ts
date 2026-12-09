import { NextRequest, NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";
import { checkAuth, unauthorizedResponse } from "@/lib/auth";
import {
  cajaColombiaCategoryMutationSchema,
  cajaColombiaCategorySchema,
} from "@/lib/schemas";
import {
  createCajaColombiaCategory,
  getCajaColombiaCategories,
  setCajaColombiaCategoryActive,
  updateCajaColombiaCategory,
} from "@/lib/finance/caja-colombia-categories";
import { FINANCE_DATA_CACHE_TAG } from "@/lib/finance";
import { publicErrorMessage } from "@/lib/api-errors";

function revalidate() {
  revalidateTag(FINANCE_DATA_CACHE_TAG, { expire: 0 });
  revalidatePath("/caja-colombia");
  revalidatePath("/");
  revalidatePath("/resumen");
}

function errorResponse(error: unknown, fallback: string) {
  return NextResponse.json({ error: publicErrorMessage(error, fallback) }, { status: 422 });
}

export async function GET(request: NextRequest) {
  if (!checkAuth(request)) return unauthorizedResponse();
  try {
    const categories = await getCajaColombiaCategories(true);
    return NextResponse.json({ categories });
  } catch (error) {
    return errorResponse(error, "No fue posible cargar las categorías");
  }
}

export async function POST(request: NextRequest) {
  if (!checkAuth(request)) return unauthorizedResponse();
  const parsed = cajaColombiaCategorySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 422 });
  try {
    const category = await createCajaColombiaCategory(parsed.data);
    revalidate();
    return NextResponse.json({ ok: true, category }, { status: 201 });
  } catch (error) {
    return errorResponse(error, "No fue posible crear la categoría");
  }
}

export async function PUT(request: NextRequest) {
  if (!checkAuth(request)) return unauthorizedResponse();
  const parsed = cajaColombiaCategoryMutationSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 422 });
  try {
    const { id, ...input } = parsed.data;
    const category = await updateCajaColombiaCategory(id, input);
    revalidate();
    return NextResponse.json({ ok: true, category });
  } catch (error) {
    return errorResponse(error, "No fue posible actualizar la categoría");
  }
}

export async function PATCH(request: NextRequest) {
  if (!checkAuth(request)) return unauthorizedResponse();
  const parsed = z.object({ id: z.number().int().positive(), isActive: z.boolean() }).safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 422 });
  try {
    await setCajaColombiaCategoryActive(parsed.data.id, parsed.data.isActive);
    revalidate();
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error, "No fue posible cambiar el estado de la categoría");
  }
}

