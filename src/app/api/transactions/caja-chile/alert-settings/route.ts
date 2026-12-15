import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { checkAuth, unauthorizedResponse } from "@/lib/auth";
import { cajaChileAlertSettingsSchema } from "@/lib/schemas";
import { saveCajaChileAlertSettings } from "@/lib/finance/caja-chile-alert-settings";
import { publicErrorMessage } from "@/lib/api-errors";

export async function PUT(request: NextRequest) {
  if (!checkAuth(request)) return unauthorizedResponse();

  const body = await request.json().catch(() => null);
  const parsed = cajaChileAlertSettingsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  try {
    await saveCajaChileAlertSettings(parsed.data);
    revalidatePath("/caja-chile");
    revalidatePath("/caja-chile/alertas");
    revalidatePath("/caja-chile/presupuestos");
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = publicErrorMessage(error, "No se pudieron guardar las alertas");
    return NextResponse.json({ error: message }, { status: 422 });
  }
}
