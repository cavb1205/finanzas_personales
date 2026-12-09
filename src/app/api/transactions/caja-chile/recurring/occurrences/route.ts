import { NextRequest, NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { checkAuth, unauthorizedResponse } from "@/lib/auth";
import { cajaChileRecurringOccurrenceSchema } from "@/lib/schemas";
import { completeCajaChileRecurringOccurrence } from "@/lib/finance/caja-chile-recurring";
import { FINANCE_DATA_CACHE_TAG } from "@/lib/finance";
import { publicErrorMessage } from "@/lib/api-errors";

function revalidate() {
  revalidateTag(FINANCE_DATA_CACHE_TAG, { expire: 0 });
  revalidatePath("/");
  revalidatePath("/caja-chile");
  revalidatePath("/caja-chile/recurrentes");
  revalidatePath("/caja-chile/presupuestos");
  revalidatePath("/resumen");
}

export async function POST(request: NextRequest) {
  if (!checkAuth(request)) return unauthorizedResponse();
  const parsed = cajaChileRecurringOccurrenceSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 422 });
  try {
    await completeCajaChileRecurringOccurrence(parsed.data);
    revalidate();
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = publicErrorMessage(error, "No se pudo registrar el movimiento recurrente");
    const duplicate = message.includes("ya fue registrado");
    return NextResponse.json({ error: message }, { status: duplicate ? 409 : 422 });
  }
}
