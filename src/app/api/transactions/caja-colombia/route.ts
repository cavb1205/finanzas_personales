import { NextRequest, NextResponse } from "next/server";
import { checkAuth, unauthorizedResponse } from "@/lib/auth";
import {
  cajaColombiaCategorizedTransactionSchema,
  mutationRequestSchema,
} from "@/lib/schemas";
import { revalidatePath, revalidateTag } from "next/cache";
import { cashLedgerRepository, FINANCE_DATA_CACHE_TAG } from "@/lib/finance";
import { getCajaColombiaCategoryBySlug } from "@/lib/finance/caja-colombia-categories";
import { publicErrorMessage } from "@/lib/api-errors";

function revalidate() {
  revalidateTag(FINANCE_DATA_CACHE_TAG, { expire: 0 });
  revalidatePath("/caja-colombia");
  revalidatePath("/");
  revalidatePath("/resumen");
}

async function toRepositoryInput(input: {
  fecha: string;
  movementKind: "income" | "expense";
  categorySlug: string;
  walletSlug: "bank" | "cash";
  descripcion: string;
  monto: number;
}) {
  const category = await getCajaColombiaCategoryBySlug(input.categorySlug);
  if (!category || category.entryKind !== input.movementKind) {
    throw new Error("La categoría no corresponde al tipo de movimiento");
  }

  return {
    fecha: input.fecha,
    categoria: category.name,
    descripcion: input.descripcion,
    ingreso: input.movementKind === "income" ? input.monto : 0,
    gasto: input.movementKind === "expense" ? input.monto : 0,
    movementKind: input.movementKind,
    walletSlug: input.walletSlug,
    categoryId: category.id,
    moneyScope: category.moneyScope,
  };
}

export async function POST(request: NextRequest) {
  if (!checkAuth(request)) return unauthorizedResponse();

  const body = await request.json().catch(() => null);
  const parsed = cajaColombiaCategorizedTransactionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  try {
    await cashLedgerRepository.createCashTransaction("colombia", await toRepositoryInput(parsed.data));
  } catch (error) {
    return NextResponse.json({ error: publicErrorMessage(error, "No se pudo guardar") }, { status: 400 });
  }
  revalidate();
  return NextResponse.json({ ok: true });
}

export async function PUT(request: NextRequest) {
  if (!checkAuth(request)) return unauthorizedResponse();

  const body = await request.json().catch(() => null);
  const parsed = cajaColombiaCategorizedTransactionSchema.merge(mutationRequestSchema).safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const { rowIndex, fingerprint, ...data } = parsed.data;
  try {
    await cashLedgerRepository.updateCashTransaction("colombia", {
      ...await toRepositoryInput(data),
      rowIndex,
      fingerprint,
    });
  } catch (error) {
    return NextResponse.json({ error: publicErrorMessage(error, "No se pudo actualizar") }, { status: 400 });
  }
  revalidate();
  return NextResponse.json({ ok: true });
}

export async function DELETE(request: NextRequest) {
  if (!checkAuth(request)) return unauthorizedResponse();

  const body = await request.json().catch(() => null);
  const parsed = mutationRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const { rowIndex, fingerprint } = parsed.data;
  try {
    await cashLedgerRepository.deleteCashTransaction("colombia", { rowIndex, fingerprint });
  } catch (error) {
    return NextResponse.json({ error: publicErrorMessage(error, "No se pudo eliminar") }, { status: 400 });
  }
  revalidate();
  return NextResponse.json({ ok: true });
}
