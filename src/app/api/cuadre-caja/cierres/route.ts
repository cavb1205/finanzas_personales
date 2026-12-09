import { NextRequest, NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { checkAuth, unauthorizedResponse } from "@/lib/auth";
import {
  treasuryDailyReconciliationMutationSchema,
  treasuryDailyReconciliationSchema,
} from "@/lib/schemas";
import {
  createTreasuryDailyReconciliation,
  getTreasuryDailyActivity,
  getTreasuryDailyReconciliation,
  updateTreasuryDailyReconciliation,
} from "@/lib/finance/treasury-daily-reconciliation";
import { FINANCE_DATA_CACHE_TAG } from "@/lib/finance";
import { publicErrorMessage } from "@/lib/api-errors";

function refresh() {
  revalidateTag(FINANCE_DATA_CACHE_TAG, { expire: 0 });
  revalidatePath("/cuadre-caja");
}

function errorResponse(error: unknown) {
  const message = publicErrorMessage(error, "No fue posible guardar el cierre");
  const status = message.includes("otro dispositivo") || message.includes("ya tiene un cierre") ? 409 : 422;
  return NextResponse.json({ error: message }, { status });
}

export async function GET(request: NextRequest) {
  if (!checkAuth(request)) return unauthorizedResponse();
  const reconciledOn = request.nextUrl.searchParams.get("date");
  if (!reconciledOn || !/^\d{4}-\d{2}-\d{2}$/.test(reconciledOn)) {
    return NextResponse.json({ error: "Fecha no válida" }, { status: 400 });
  }
  const [reconciliation, activity] = await Promise.all([
    getTreasuryDailyReconciliation(reconciledOn),
    getTreasuryDailyActivity(reconciledOn),
  ]);
  return NextResponse.json({ reconciliation, activity });
}

export async function POST(request: NextRequest) {
  if (!checkAuth(request)) return unauthorizedResponse();
  const parsed = treasuryDailyReconciliationSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  try {
    await createTreasuryDailyReconciliation(parsed.data);
    refresh();
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PUT(request: NextRequest) {
  if (!checkAuth(request)) return unauthorizedResponse();
  const parsed = treasuryDailyReconciliationMutationSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  try {
    await updateTreasuryDailyReconciliation(parsed.data);
    refresh();
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
