import { NextRequest, NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { checkAuth, unauthorizedResponse } from "@/lib/auth";
import { cajaChileCategoryReviewSchema } from "@/lib/schemas";
import { applyCajaChileCategoryReview } from "@/lib/finance/caja-chile-review";
import { FINANCE_DATA_CACHE_TAG } from "@/lib/finance";
import { publicErrorMessage } from "@/lib/api-errors";

function revalidate() {
  revalidateTag(FINANCE_DATA_CACHE_TAG, { expire: 0 });
  revalidatePath("/caja-chile");
  revalidatePath("/caja-chile/categorizar");
  revalidatePath("/");
  revalidatePath("/resumen");
}

export async function PATCH(request: NextRequest) {
  if (!checkAuth(request)) return unauthorizedResponse();

  const body = await request.json().catch(() => null);
  const parsed = cajaChileCategoryReviewSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  try {
    const result = await applyCajaChileCategoryReview(parsed.data);
    revalidate();
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    const message = publicErrorMessage(error, "No se pudo aplicar la categoría");
    return NextResponse.json({ error: message }, { status: 422 });
  }
}
