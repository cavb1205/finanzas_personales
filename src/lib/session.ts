import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * Sesión firmada. La cookie ya no contiene la clave de acceso: guarda un
 * identificador aleatorio, la fecha de expiración y una firma HMAC.
 *
 * La firma usa MICAJA_SESSION_SECRET o, si no existe, MICAJA_AUTH_TOKEN.
 * Cambiar cualquiera de los dos invalida todas las sesiones abiertas.
 *
 * Solo depende de node:crypto, por lo que sirve en el proxy (runtime Node.js)
 * y en los route handlers.
 */

export const SESSION_COOKIE = "micaja_session";
/** Cookie anterior que guardaba la clave en claro; se elimina al entrar o salir. */
export const LEGACY_AUTH_COOKIE = "micaja_auth";
export const SESSION_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;

const VERSION = "v1";

function signingSecret(): string | null {
  const secret = process.env.MICAJA_SESSION_SECRET || process.env.MICAJA_AUTH_TOKEN;
  return secret && secret.length > 0 ? secret : null;
}

function sign(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(`${VERSION}.${payload}`).digest("base64url");
}

/** Compara dos textos en tiempo constante sin revelar su longitud. */
export function constantTimeEquals(received: string, expected: string): boolean {
  const a = createHash("sha256").update(received).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

export function createSessionToken(now = Date.now()): string {
  const secret = signingSecret();
  if (!secret) throw new Error("Falta MICAJA_AUTH_TOKEN o MICAJA_SESSION_SECRET");
  const expiresAt = Math.floor(now / 1000) + SESSION_MAX_AGE_SECONDS;
  const payload = `${expiresAt}.${randomBytes(18).toString("base64url")}`;
  return `${VERSION}.${payload}.${sign(payload, secret)}`;
}

export function verifySessionToken(token: string | undefined | null, now = Date.now()): boolean {
  const secret = signingSecret();
  if (!secret || !token) return false;
  const parts = token.split(".");
  if (parts.length !== 4 || parts[0] !== VERSION) return false;
  const expiresAt = Number(parts[1]);
  if (!Number.isInteger(expiresAt) || expiresAt * 1000 <= now) return false;
  const payload = `${parts[1]}.${parts[2]}`;
  return constantTimeEquals(parts[3], sign(payload, secret));
}
