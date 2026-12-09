import { NextRequest, NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { checkAuth, unauthorizedResponse } from "@/lib/auth";
import {
  treasuryArchiveSchema,
  treasuryRouteMutationSchema,
  treasuryRouteSchema,
} from "@/lib/schemas";
import {
  archiveTreasuryRoute,
  createTreasuryRoute,
  updateTreasuryRoute,
} from "@/lib/finance/cash-reconciliation";
import { FINANCE_DATA_CACHE_TAG } from "@/lib/finance";
import { publicErrorMessage } from "@/lib/api-errors";

function refreshTreasury() {
  revalidateTag(FINANCE_DATA_CACHE_TAG, { expire: 0 });
  revalidatePath("/cuadre-caja");
}

function errorResponse(error: unknown) {
  const message = publicErrorMessage(error, "No fue posible guardar el cambio");
  const status = message.includes("otro dispositivo") || message.includes("con Caja sistema") ? 409 : 422;
  return NextResponse.json({ error: message }, { status });
}

export async function POST(request: NextRequest) {
  if (!checkAuth(request)) return unauthorizedResponse();
  const parsed = treasuryRouteSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  try {
    await createTreasuryRoute(parsed.data);
    refreshTreasury();
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PUT(request: NextRequest) {
  if (!checkAuth(request)) return unauthorizedResponse();
  const parsed = treasuryRouteMutationSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  try {
    await updateTreasuryRoute(parsed.data);
    refreshTreasury();
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(request: NextRequest) {
  if (!checkAuth(request)) return unauthorizedResponse();
  const parsed = treasuryArchiveSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  try {
    await archiveTreasuryRoute(parsed.data);
    refreshTreasury();
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
