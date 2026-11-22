import { NextRequest, NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { checkAuth, unauthorizedResponse } from "@/lib/auth";
import { syncMyMoneySystemCash } from "@/lib/finance/my-money-system-sync";
import { FINANCE_DATA_CACHE_TAG } from "@/lib/finance";

export async function POST(request: NextRequest) {
  if (!checkAuth(request)) return unauthorizedResponse();
  const result = await syncMyMoneySystemCash();
  if (result.status === "error") return NextResponse.json({ error: result.message }, { status: 502 });
  revalidateTag(FINANCE_DATA_CACHE_TAG, { expire: 0 });
  revalidatePath("/cuadre-caja");
  return NextResponse.json({ ok: true, sync: result });
}
