import { NextRequest, NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { checkAuth, unauthorizedResponse } from "@/lib/auth";
import {
  treasuryCollectionReportMutationSchema,
  treasuryCollectionReportSchema,
} from "@/lib/schemas";
import {
  createTreasuryCollectionReport,
  updateTreasuryCollectionReport,
} from "@/lib/finance/treasury-movements";
import { FINANCE_DATA_CACHE_TAG } from "@/lib/finance";
import { publicErrorMessage } from "@/lib/api-errors";

function refresh() {
  revalidateTag(FINANCE_DATA_CACHE_TAG, { expire: 0 });
  revalidatePath("/cuadre-caja");
  revalidatePath("/cuadre-caja/sueldos");
}

function fail(error: unknown) {
  const message = publicErrorMessage(error, "No fue posible guardar el recaudo");
  const status = message.includes("otro dispositivo") || message.includes("ya existe") || message.includes("ya fue pagado") ? 409 : 422;
  return NextResponse.json({ error: message }, { status });
}

export async function POST(request: NextRequest) {
  if (!checkAuth(request)) return unauthorizedResponse();
  const parsed = treasuryCollectionReportSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  try {
    await createTreasuryCollectionReport(parsed.data);
    refresh();
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (error) {
    return fail(error);
  }
}

export async function PUT(request: NextRequest) {
  if (!checkAuth(request)) return unauthorizedResponse();
  const parsed = treasuryCollectionReportMutationSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  try {
    await updateTreasuryCollectionReport(parsed.data);
    refresh();
    return NextResponse.json({ ok: true });
  } catch (error) {
    return fail(error);
  }
}
