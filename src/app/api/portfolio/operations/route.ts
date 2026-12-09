import { NextRequest, NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { checkAuth, unauthorizedResponse } from "@/lib/auth";
import { portfolioOperationDeleteSchema, portfolioOperationMutationSchema, portfolioOperationUpdateSchema } from "@/lib/schemas";
import { createPortfolioAsset, createPortfolioBroker, createPortfolioOperation, deletePortfolioOperation, PortfolioOperationConflictError, updatePortfolioOperation } from "@/lib/finance/portfolio";
import { FINANCE_DATA_CACHE_TAG } from "@/lib/finance";
import { publicErrorMessage } from "@/lib/api-errors";

export async function POST(request: NextRequest) {
  if (!checkAuth(request)) return unauthorizedResponse();
  const parsed = portfolioOperationMutationSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join(" · ") }, { status: 422 });
  try {
    const input = parsed.data;
    const broker = input.brokerId ? { id: input.brokerId } : await createPortfolioBroker(input.newBrokerName!);
    const asset = input.assetId ? { id: input.assetId } : await createPortfolioAsset(input.newAsset!);
    const operation = await createPortfolioOperation({
      brokerId: broker.id, assetId: asset.id, occurredOn: input.occurredOn,
      operationType: input.operationType, quantity: input.quantity, unitPrice: input.unitPrice,
      grossAmount: input.grossAmount, feeAmount: input.feeAmount, notes: input.notes,
    });
    revalidateTag(FINANCE_DATA_CACHE_TAG, { expire: 0 });
    revalidatePath("/portafolio");
    revalidatePath("/");
    revalidatePath("/resumen");
    return NextResponse.json({ ok: true, operation }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: publicErrorMessage(error, "No se pudo registrar la operación") }, { status: 422 });
  }
}

function mutationError(error: unknown, fallback: string): NextResponse {
  const message = publicErrorMessage(error, fallback);
  return NextResponse.json({ error: message }, { status: error instanceof PortfolioOperationConflictError ? 409 : 422 });
}

function refreshPortfolio(): void {
  revalidateTag(FINANCE_DATA_CACHE_TAG, { expire: 0 });
  revalidatePath("/portafolio");
  revalidatePath("/");
  revalidatePath("/resumen");
}

export async function PUT(request: NextRequest) {
  if (!checkAuth(request)) return unauthorizedResponse();
  const parsed = portfolioOperationUpdateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join(" · ") }, { status: 422 });
  try {
    const { id, version, ...input } = parsed.data;
    const broker = input.brokerId ? { id: input.brokerId } : await createPortfolioBroker(input.newBrokerName!);
    const asset = input.assetId ? { id: input.assetId } : await createPortfolioAsset(input.newAsset!);
    const operation = await updatePortfolioOperation(id, version, {
      ...input, brokerId: broker.id, assetId: asset.id,
    });
    refreshPortfolio();
    return NextResponse.json({ ok: true, operation });
  } catch (error) {
    return mutationError(error, "No se pudo actualizar la operación");
  }
}

export async function DELETE(request: NextRequest) {
  if (!checkAuth(request)) return unauthorizedResponse();
  const parsed = portfolioOperationDeleteSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join(" · ") }, { status: 422 });
  try {
    await deletePortfolioOperation(parsed.data.id, parsed.data.version);
    refreshPortfolio();
    return NextResponse.json({ ok: true });
  } catch (error) {
    return mutationError(error, "No se pudo eliminar la operación");
  }
}
