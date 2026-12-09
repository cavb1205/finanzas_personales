import { NextRequest, NextResponse } from "next/server";
import { verifyAccessKey, createAuthResponse, clearAuthResponse } from "@/lib/auth";
import { clientKey, getLoginLimitStatus, recordLoginAttempt, WINDOW_MINUTES } from "@/lib/login-rate-limit";

export const runtime = "nodejs";

export async function DELETE() {
  return clearAuthResponse();
}

function tooManyAttempts(retryAfterSeconds: number) {
  const minutes = Math.max(1, Math.ceil(retryAfterSeconds / 60));
  return NextResponse.json(
    { error: `Demasiados intentos fallidos. Espera ${minutes} minuto${minutes === 1 ? "" : "s"} e inténtalo otra vez.` },
    { status: 429, headers: { "Retry-After": String(retryAfterSeconds) } }
  );
}

export async function POST(request: NextRequest) {
  const key = clientKey(request.headers);
  const limit = await getLoginLimitStatus(key);
  if (limit.blocked) return tooManyAttempts(limit.retryAfterSeconds);

  const body = await request.json().catch(() => null);
  const token = body && typeof body === "object" ? (body as { token?: unknown }).token : undefined;
  if (typeof token !== "string" || !token.trim()) {
    return NextResponse.json({ error: "Escribe tu clave de acceso." }, { status: 400 });
  }

  if (!verifyAccessKey(token)) {
    await recordLoginAttempt(key, false);
    // Pequeña espera para encarecer los intentos automáticos.
    await new Promise((resolve) => setTimeout(resolve, 400));
    const after = await getLoginLimitStatus(key);
    if (after.blocked) return tooManyAttempts(after.retryAfterSeconds);
    return NextResponse.json(
      { error: `Clave incorrecta. Tras varios intentos fallidos el acceso se bloquea ${WINDOW_MINUTES} minutos.` },
      { status: 401 }
    );
  }

  await recordLoginAttempt(key, true);
  return createAuthResponse();
}
