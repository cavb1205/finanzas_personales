import { NextRequest, NextResponse } from "next/server";
import { checkAuth, unauthorizedResponse } from "@/lib/auth";
import {
  cajaChileCategorizedTransactionSchema,
  cajaTransactionSchema,
  mutationRequestSchema,
  type CajaChileCategorizedTransactionInput,
} from "@/lib/schemas";
import { revalidatePath, revalidateTag } from "next/cache";
import { cashLedgerRepository, FINANCE_DATA_CACHE_TAG } from "@/lib/finance";
import type { CategorizedCashTransactionInput } from "@/lib/finance/cash-ledger-repository";
import { CAJA_CHILE_CATEGORY_SEEDS } from "@/lib/finance/caja-chile-taxonomy";
import { getDatabasePool } from "@/lib/db";
import { publicErrorMessage } from "@/lib/api-errors";

type CashCategoryRecord = {
  id: string;
  name: string;
};

class InvalidCategoryError extends Error {}

function revalidate() {
  revalidateTag(FINANCE_DATA_CACHE_TAG, { expire: 0 });
  revalidatePath("/caja-chile");
  revalidatePath("/");
  revalidatePath("/resumen");
}

function mutationErrorResponse(error: unknown) {
  const message = publicErrorMessage(error, "No fue posible guardar el movimiento");
  const isConflict = message.includes("modificado externamente") || message.includes("ya no existe");
  const isInvalidCategory = error instanceof InvalidCategoryError;
  return NextResponse.json(
    { error: message },
    { status: isConflict ? 409 : isInvalidCategory ? 422 : 500 }
  );
}

function usesPostgresForChile(): boolean {
  const provider = process.env.CASH_CHILE_DATA_SOURCE ?? process.env.FINANCE_DATA_SOURCE ?? "sheets";
  return provider === "postgres";
}

async function resolveCategory(
  input: CajaChileCategorizedTransactionInput
): Promise<{ id?: number; name: string }> {
  if (!usesPostgresForChile()) {
    const category = CAJA_CHILE_CATEGORY_SEEDS.find(
      (item) => item.slug === input.categorySlug && item.entryKind === input.movementKind
    );
    if (!category) throw new InvalidCategoryError("La categoría no corresponde al tipo de movimiento");
    return { name: category.name };
  }

  const { rows } = await getDatabasePool().query<CashCategoryRecord>(
    `SELECT id, name
     FROM cash_categories
     WHERE country_code = 'CL'
       AND slug = $1
       AND entry_kind = $2
       AND is_active = TRUE`,
    [input.categorySlug, input.movementKind]
  );
  const category = rows[0];
  if (!category) throw new InvalidCategoryError("La categoría no corresponde al tipo de movimiento");
  return { id: Number(category.id), name: category.name };
}

async function toCategorizedTransaction(
  input: CajaChileCategorizedTransactionInput
): Promise<CategorizedCashTransactionInput> {
  const category = await resolveCategory(input);
  return {
    fecha: input.fecha,
    categoria: category.name,
    descripcion: input.descripcion,
    ingreso: input.movementKind === "income" ? input.monto : 0,
    gasto: input.movementKind === "expense" ? input.monto : 0,
    categoryId: category.id,
    movementKind: input.movementKind,
    moneyScope: input.moneyScope,
    merchant: input.merchant,
    notes: input.notes,
    needsCategoryReview: false,
  };
}

export async function POST(request: NextRequest) {
  if (!checkAuth(request)) return unauthorizedResponse();

  const body = await request.json().catch(() => null);
  const categorized = cajaChileCategorizedTransactionSchema.safeParse(body);
  if (categorized.success) {
    try {
      await cashLedgerRepository.createCashTransaction(
        "chile",
        await toCategorizedTransaction(categorized.data)
      );
      revalidate();
      return NextResponse.json({ ok: true });
    } catch (error) {
      return mutationErrorResponse(error);
    }
  }

  const parsed = cajaTransactionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  try {
    await cashLedgerRepository.createCashTransaction("chile", parsed.data);
    revalidate();
    return NextResponse.json({ ok: true });
  } catch (error) {
    return mutationErrorResponse(error);
  }
}

export async function PUT(request: NextRequest) {
  if (!checkAuth(request)) return unauthorizedResponse();

  const body = await request.json().catch(() => null);
  const categorized = cajaChileCategorizedTransactionSchema
    .extend({
      rowIndex: mutationRequestSchema.shape.rowIndex,
      fingerprint: mutationRequestSchema.shape.fingerprint,
    })
    .safeParse(body);
  if (categorized.success) {
    const { rowIndex, fingerprint, ...input } = categorized.data;
    try {
      await cashLedgerRepository.updateCashTransaction("chile", {
        ...(await toCategorizedTransaction(input)),
        rowIndex,
        fingerprint,
      });
      revalidate();
      return NextResponse.json({ ok: true });
    } catch (error) {
      return mutationErrorResponse(error);
    }
  }

  const parsed = cajaTransactionSchema.merge(mutationRequestSchema).safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const { rowIndex, fingerprint, ...data } = parsed.data;
  try {
    await cashLedgerRepository.updateCashTransaction("chile", {
      ...data,
      rowIndex,
      fingerprint,
    });
    revalidate();
    return NextResponse.json({ ok: true });
  } catch (error) {
    return mutationErrorResponse(error);
  }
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
    await cashLedgerRepository.deleteCashTransaction("chile", { rowIndex, fingerprint });
    revalidate();
    return NextResponse.json({ ok: true });
  } catch (error) {
    return mutationErrorResponse(error);
  }
}
