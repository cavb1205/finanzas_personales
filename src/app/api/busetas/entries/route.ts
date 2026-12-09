import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { revalidatePath, revalidateTag } from "next/cache";
import { checkAuth, unauthorizedResponse } from "@/lib/auth";
import { FINANCE_DATA_CACHE_TAG } from "@/lib/finance";
import { busetaEntryMutationSchema } from "@/lib/schemas";
import { createBusetaEntry, deleteBusetaEntry, updateBusetaEntry } from "@/lib/finance/busetas";
import { publicErrorMessage } from "@/lib/api-errors";

function invalidateBusetas(): void {
  revalidateTag(FINANCE_DATA_CACHE_TAG, { expire: 0 });
  revalidatePath("/busetas");
  revalidatePath("/");
}

export async function POST(request: NextRequest) {
  if (!checkAuth(request)) return unauthorizedResponse();
  const parsed = busetaEntryMutationSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 422 });
  try {
    const result = await createBusetaEntry({ ...parsed.data, sourceSystem: "manual" });
    invalidateBusetas();
    return NextResponse.json({ ok: true, entry: result.entry }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: publicErrorMessage(error, "No se pudo guardar el registro") }, { status: 422 });
  }
}

export async function PUT(request: NextRequest) {
  if (!checkAuth(request)) return unauthorizedResponse();
  const body = await request.json().catch(() => null);
  const parsed = busetaEntryMutationSchema.and(
    z.object({ id: z.coerce.number().int().positive(), version: z.coerce.number().int().positive() })
  ).safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 422 });
  try {
    const { id, version, ...input } = parsed.data;
    const entry = await updateBusetaEntry(id, version, { ...input, sourceSystem: "manual" });
    invalidateBusetas();
    return NextResponse.json({ ok: true, entry });
  } catch (error) {
    return NextResponse.json({ error: publicErrorMessage(error, "No se pudo actualizar el registro") }, { status: 409 });
  }
}

export async function DELETE(request: NextRequest) {
  if (!checkAuth(request)) return unauthorizedResponse();
  const body = await request.json().catch(() => null);
  const parsed = z.object({ id: z.coerce.number().int().positive(), version: z.coerce.number().int().positive() }).safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 422 });
  try {
    await deleteBusetaEntry(parsed.data.id, parsed.data.version);
    invalidateBusetas();
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ error: publicErrorMessage(error, "No se pudo eliminar el registro") }, { status: 409 });
  }
}
