import { NextRequest, NextResponse } from "next/server";

const COOKIE_NAME = "micaja_auth";

const PUBLIC_PATHS = [
  "/login",
  "/api/auth",
  "/api/revalidate",
  "/api/prices",
  "/api/price-history",
  // n8n authenticates this machine-to-machine endpoint with its own bearer token.
  "/api/integrations/busetas",
  // Read-only agent API (Jarvis via n8n): GET only, own bearer token (MICAJA_AGENT_TOKEN).
  "/api/agent/",
];

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (PUBLIC_PATHS.some((path) => pathname.startsWith(path))) {
    return NextResponse.next();
  }

  const expectedToken = process.env.MICAJA_AUTH_TOKEN;
  const isAuthenticated = Boolean(expectedToken) &&
    request.cookies.get(COOKIE_NAME)?.value === expectedToken;

  if (!isAuthenticated) {
    const loginUrl = new URL("/login", request.nextUrl);
    loginUrl.searchParams.set("from", pathname);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|icon.svg|manifest.json).*)",
  ],
};
