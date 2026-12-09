import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/session";

/**
 * Rutas que no exigen la sesión web. Cada una se compara como ruta exacta o
 * como prefijo de carpeta (`/api/agent` cubre `/api/agent/resumen`, pero no
 * `/api/agentes`).
 */
const PUBLIC_PATHS = [
  "/login",
  "/api/auth",
  // Usa su propio token (MICAJA_REVALIDATE_TOKEN).
  "/api/revalidate",
  // n8n authenticates this machine-to-machine endpoint with its own bearer token.
  "/api/integrations/busetas",
  // Read-only agent API (Jarvis via n8n): GET only, own bearer token (MICAJA_AGENT_TOKEN).
  "/api/agent",
];

function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`));
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (isPublicPath(pathname)) {
    return NextResponse.next();
  }

  if (!verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value)) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "No autorizado. Inicia sesión primero." }, { status: 401 });
    }
    const loginUrl = new URL("/login", request.nextUrl);
    loginUrl.searchParams.set("from", pathname);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    // Archivos públicos de la app instalable: iOS los pide sin cookie de sesión.
    "/((?!_next/static|_next/image|favicon.ico|icon.svg|icon-192.png|icon-512.png|icon-maskable-512.png|apple-touch-icon.png|manifest.json).*)",
  ],
};
