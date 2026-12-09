import { NextRequest, NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { checkAuth, unauthorizedResponse } from "@/lib/auth";
import { FINANCE_DATA_CACHE_TAG } from "@/lib/finance";
import {
  realEstatePaymentDeleteSchema,
  realEstatePaymentMutationSchema,
  realEstatePaymentSchema,
} from "@/lib/schemas";
import { realEstateRepository } from "@/lib/real-estate/repository";
import { publicErrorMessage } from "@/lib/api-errors";

function refresh() {
  revalidateTag(FINANCE_DATA_CACHE_TAG, { expire: 0 });
  revalidatePath("/inmueble");
  revalidatePath("/");
  revalidatePath("/resumen");
  revalidatePath("/caja-colombia");
}

function errorResponse(error: unknown, fallback: string) {
  return NextResponse.json({ error: publicErrorMessage(error, fallback) }, { status: 422 });
}

export async function GET(request: NextRequest) {
  if (!checkAuth(request)) return unauthorizedResponse();
  try {
    return NextResponse.json({ overview: await realEstateRepository.getOverview() });
  } catch (error) {
    return errorResponse(error, "No fue posible cargar el inmueble");
  }
}

export async function POST(request: NextRequest) {
  if (!checkAuth(request)) return unauthorizedResponse();
  const parsed = realEstatePaymentSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 422 });
  try {
    await realEstateRepository.createPayment(parsed.data);
    refresh();
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (error) {
    return errorResponse(error, "No fue posible registrar el pago");
  }
}

export async function PUT(request: NextRequest) {
  if (!checkAuth(request)) return unauthorizedResponse();
  const parsed = realEstatePaymentMutationSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 422 });
  try {
    await realEstateRepository.updatePayment(parsed.data);
    refresh();
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error, "No fue posible actualizar el pago");
  }
}

export async function DELETE(request: NextRequest) {
  if (!checkAuth(request)) return unauthorizedResponse();
  const parsed = realEstatePaymentDeleteSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 422 });
  try {
    await realEstateRepository.deletePayment(parsed.data);
    refresh();
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error, "No fue posible eliminar el pago");
  }
}

