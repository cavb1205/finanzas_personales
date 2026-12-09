import { NextRequest, NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { checkAuth, unauthorizedResponse } from "@/lib/auth";
import { treasuryArchiveSchema, treasuryWorkerMutationSchema, treasuryWorkerSchema } from "@/lib/schemas";
import { archiveTreasuryWorker, createTreasuryWorker, updateTreasuryWorker } from "@/lib/finance/treasury-payroll";
import { FINANCE_DATA_CACHE_TAG } from "@/lib/finance";
import { publicErrorMessage } from "@/lib/api-errors";

function refresh() { revalidateTag(FINANCE_DATA_CACHE_TAG, { expire: 0 }); revalidatePath("/cuadre-caja"); revalidatePath("/cuadre-caja/sueldos"); }
function fail(error: unknown) { const message = publicErrorMessage(error, "No fue posible guardar el trabajador"); return NextResponse.json({ error: message }, { status: message.includes("otro dispositivo") ? 409 : 422 }); }
export async function POST(request: NextRequest) { if (!checkAuth(request)) return unauthorizedResponse(); const parsed = treasuryWorkerSchema.safeParse(await request.json().catch(() => null)); if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 }); try { await createTreasuryWorker(parsed.data); refresh(); return NextResponse.json({ ok: true }, { status: 201 }); } catch (error) { return fail(error); } }
export async function PUT(request: NextRequest) { if (!checkAuth(request)) return unauthorizedResponse(); const parsed = treasuryWorkerMutationSchema.safeParse(await request.json().catch(() => null)); if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 }); try { await updateTreasuryWorker(parsed.data); refresh(); return NextResponse.json({ ok: true }); } catch (error) { return fail(error); } }
export async function DELETE(request: NextRequest) { if (!checkAuth(request)) return unauthorizedResponse(); const parsed = treasuryArchiveSchema.safeParse(await request.json().catch(() => null)); if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 }); try { await archiveTreasuryWorker(parsed.data); refresh(); return NextResponse.json({ ok: true }); } catch (error) { return fail(error); } }
