import { NextRequest, NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { checkAuth, unauthorizedResponse } from "@/lib/auth";
import { cajaChileBudgetsSchema } from "@/lib/schemas";
import { saveCajaChileBudgets } from "@/lib/finance/caja-chile-budgets";
import { FINANCE_DATA_CACHE_TAG } from "@/lib/finance";
import { publicErrorMessage } from "@/lib/api-errors";

export async function PUT(request: NextRequest) {
  if (!checkAuth(request)) return unauthorizedResponse();

  const body = await request.json().catch(() => null);
  const parsed = cajaChileBudgetsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  try {
    await saveCajaChileBudgets(parsed.data.budgets);
    revalidateTag(FINANCE_DATA_CACHE_TAG, { expire: 0 });
    revalidatePath("/caja-chile");
    revalidatePath("/caja-chile/presupuestos");
    revalidatePath("/");
    revalidatePath("/resumen");
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = publicErrorMessage(error, "No se pudieron guardar los presupuestos");
    return NextResponse.json({ error: message }, { status: 422 });
  }
}
