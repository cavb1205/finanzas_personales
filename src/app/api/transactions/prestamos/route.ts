import { NextRequest, NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { checkAuth, unauthorizedResponse } from "@/lib/auth";
import { FINANCE_DATA_CACHE_TAG } from "@/lib/finance/cache";
import { loanEntryDeleteSchema, loanEntryMutationSchema, loanEntrySchema } from "@/lib/schemas";
import { loansRepository } from "@/lib/loans/repository";
import { publicErrorMessage } from "@/lib/api-errors";

function revalidate() {
  revalidateTag(FINANCE_DATA_CACHE_TAG, { expire: 0 });
  revalidatePath("/prestamos");
  revalidatePath("/");
  revalidatePath("/resumen");
}

function errorResponse(error: unknown, fallback: string) {
  return NextResponse.json({ error: publicErrorMessage(error, fallback) }, { status: 422 });
}

export async function POST(request: NextRequest) {
  if (!checkAuth(request)) return unauthorizedResponse();
  const parsed = loanEntrySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 422 });

  try {
    await loansRepository.create(parsed.data);
    revalidate();
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (error) {
    return errorResponse(error, "No fue posible registrar el movimiento");
  }
}

export async function GET(request: NextRequest) {
  if (!checkAuth(request)) return unauthorizedResponse();

  try {
    const ledger = await loansRepository.getLedger();
    const people = Array.from(
      new Map(
        ledger.resumen.map((item) => [
          `${item.personId}:${item.persona.toLocaleLowerCase("es")}`,
          { id: item.personId, name: item.persona },
        ]),
      ).values(),
    ).sort((left, right) => left.name.localeCompare(right.name, "es"));
    return NextResponse.json({ people });
  } catch (error) {
    return errorResponse(error, "No fue posible cargar las personas");
  }
}

export async function PUT(request: NextRequest) {
  if (!checkAuth(request)) return unauthorizedResponse();
  const parsed = loanEntryMutationSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 422 });

  try {
    await loansRepository.update(parsed.data);
    revalidate();
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error, "No fue posible actualizar el movimiento");
  }
}

export async function DELETE(request: NextRequest) {
  if (!checkAuth(request)) return unauthorizedResponse();
  const body = await request.json().catch(() => null);
  const parsed = loanEntryDeleteSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 422 });

  try {
    await loansRepository.delete(parsed.data);
    revalidate();
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error, "No fue posible eliminar el movimiento");
  }
}
