import { NextRequest, NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { checkAuth, unauthorizedResponse } from "@/lib/auth";
import {
  cajaChileIdSchema,
  cajaChileRecurringRuleMutationSchema,
  cajaChileRecurringRuleSchema,
} from "@/lib/schemas";
import {
  createCajaChileRecurringRule,
  deleteCajaChileRecurringRule,
  updateCajaChileRecurringRule,
} from "@/lib/finance/caja-chile-recurring";
import { FINANCE_DATA_CACHE_TAG } from "@/lib/finance";
import { publicErrorMessage } from "@/lib/api-errors";

function revalidate() {
  revalidateTag(FINANCE_DATA_CACHE_TAG, { expire: 0 });
  revalidatePath("/caja-chile");
  revalidatePath("/caja-chile/recurrentes");
  revalidatePath("/resumen");
  revalidatePath("/");
}

function invalidInput(error: { flatten: () => unknown }) {
  return NextResponse.json({ error: error.flatten() }, { status: 422 });
}

function failure(error: unknown) {
  return NextResponse.json(
    { error: publicErrorMessage(error, "No fue posible guardar la regla") },
    { status: 422 }
  );
}

export async function POST(request: NextRequest) {
  if (!checkAuth(request)) return unauthorizedResponse();
  const parsed = cajaChileRecurringRuleSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return invalidInput(parsed.error);
  try {
    await createCajaChileRecurringRule(parsed.data);
    revalidate();
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (error) {
    return failure(error);
  }
}

export async function PUT(request: NextRequest) {
  if (!checkAuth(request)) return unauthorizedResponse();
  const parsed = cajaChileRecurringRuleMutationSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return invalidInput(parsed.error);
  try {
    const { id, ...input } = parsed.data;
    await updateCajaChileRecurringRule(id, input);
    revalidate();
    return NextResponse.json({ ok: true });
  } catch (error) {
    return failure(error);
  }
}

export async function DELETE(request: NextRequest) {
  if (!checkAuth(request)) return unauthorizedResponse();
  const parsed = cajaChileIdSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return invalidInput(parsed.error);
  try {
    await deleteCajaChileRecurringRule(parsed.data.id);
    revalidate();
    return NextResponse.json({ ok: true });
  } catch (error) {
    return failure(error);
  }
}
