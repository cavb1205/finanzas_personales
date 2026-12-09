import { NextRequest, NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { checkAuth, unauthorizedResponse } from "@/lib/auth";
import { treasuryCashMovementMutationSchema, treasuryCashMovementSchema } from "@/lib/schemas";
import { createTreasuryCashMovement, updateTreasuryCashMovement } from "@/lib/finance/treasury-movements";
import { FINANCE_DATA_CACHE_TAG } from "@/lib/finance";
import { publicErrorMessage } from "@/lib/api-errors";

function refresh() {
  revalidateTag(FINANCE_DATA_CACHE_TAG, { expire: 0 });
  revalidatePath("/cuadre-caja");
}

export async function POST(request: NextRequest) {
  if (!checkAuth(request)) return unauthorizedResponse();
  const parsed = treasuryCashMovementSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  try {
    await createTreasuryCashMovement(parsed.data);
    refresh();
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (error) {
    const message = publicErrorMessage(error, "No fue posible guardar el movimiento");
    const status = message.includes("saldo suficiente") ? 409 : 422;
    return NextResponse.json({ error: message }, { status });
  }
}

export async function PUT(request: NextRequest) {
  if (!checkAuth(request)) return unauthorizedResponse();
  const parsed = treasuryCashMovementMutationSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  try {
    await updateTreasuryCashMovement(parsed.data);
    refresh();
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = publicErrorMessage(error, "No fue posible corregir el movimiento");
    const status = message.includes("saldo suficiente") || message.includes("otro dispositivo") ? 409 : 422;
    return NextResponse.json({ error: message }, { status });
  }
}
