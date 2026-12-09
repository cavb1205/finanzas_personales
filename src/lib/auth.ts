import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import {
  LEGACY_AUTH_COOKIE,
  SESSION_COOKIE,
  SESSION_MAX_AGE_SECONDS,
  constantTimeEquals,
  createSessionToken,
  verifySessionToken,
} from "@/lib/session";

/**
 * Compara la clave de acceso escrita en el login con MICAJA_AUTH_TOKEN.
 * Solo se usa al iniciar sesión; las demás peticiones validan la cookie firmada.
 */
export function verifyAccessKey(key: string): boolean {
  const expected = process.env.MICAJA_AUTH_TOKEN;
  if (!expected || !key) return false;
  return constantTimeEquals(key, expected);
}

const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "strict" as const,
  path: "/",
};

/** Respuesta que abre una sesión nueva y elimina la cookie antigua. */
export function createAuthResponse(): NextResponse {
  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, createSessionToken(), { ...cookieOptions, maxAge: SESSION_MAX_AGE_SECONDS });
  response.cookies.set(LEGACY_AUTH_COOKIE, "", { ...cookieOptions, maxAge: 0, expires: new Date(0) });
  return response;
}

/** Cierra la sesión borrando la cookie actual y la antigua. */
export function clearAuthResponse(): NextResponse {
  const response = NextResponse.json({ ok: true });
  for (const name of [SESSION_COOKIE, LEGACY_AUTH_COOKIE]) {
    response.cookies.set(name, "", { ...cookieOptions, maxAge: 0, expires: new Date(0) });
  }
  return response;
}

/** Valida la sesión de una petición. Úsalo en route handlers antes de mutar datos. */
export function checkAuth(request: NextRequest): boolean {
  return verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value);
}

export function unauthorizedResponse(): NextResponse {
  return NextResponse.json(
    { error: "No autorizado. Inicia sesión primero." },
    { status: 401 }
  );
}

/** Valida la sesión desde server components. */
export async function isAuthenticated(): Promise<boolean> {
  const cookieStore = await cookies();
  return verifySessionToken(cookieStore.get(SESSION_COOKIE)?.value);
}
