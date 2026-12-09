import { NextRequest, NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { checkAuth, unauthorizedResponse } from "@/lib/auth";
import { treasuryPayrollCollectionSchema, treasuryPayrollPaymentSchema } from "@/lib/schemas";
import { payTreasuryPayroll, saveTreasuryPayrollCollections } from "@/lib/finance/treasury-payroll";
import { FINANCE_DATA_CACHE_TAG } from "@/lib/finance";
import { publicErrorMessage } from "@/lib/api-errors";

function refresh() { revalidateTag(FINANCE_DATA_CACHE_TAG, { expire: 0 }); revalidatePath("/cuadre-caja"); revalidatePath("/cuadre-caja/sueldos"); }
function fail(error: unknown) { const message = publicErrorMessage(error, "No fue posible guardar el sueldo"); return NextResponse.json({ error: message }, { status: message.includes("ya fue") || message.includes("saldo suficiente") ? 409 : 422 }); }
export async function PUT(request: NextRequest) { if (!checkAuth(request)) return unauthorizedResponse(); const parsed = treasuryPayrollCollectionSchema.safeParse(await request.json().catch(() => null)); if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 }); try { await saveTreasuryPayrollCollections(parsed.data); refresh(); return NextResponse.json({ ok: true }); } catch (error) { return fail(error); } }
export async function POST(request: NextRequest) { if (!checkAuth(request)) return unauthorizedResponse(); const parsed = treasuryPayrollPaymentSchema.safeParse(await request.json().catch(() => null)); if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 }); try { await payTreasuryPayroll(parsed.data); refresh(); return NextResponse.json({ ok: true }); } catch (error) { return fail(error); } }
