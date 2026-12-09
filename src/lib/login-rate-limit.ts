import { createHash } from "node:crypto";
import { getDatabasePool } from "@/lib/db";

/**
 * Límite de intentos fallidos de inicio de sesión por cliente.
 * - Máximo MAX_FAILURES fallos en WINDOW_MINUTES por IP (guardada como hash).
 * - Persistente en PostgreSQL (tabla auth_login_attempts, migración 022) para que
 *   funcione aunque Vercel use varias instancias.
 * - Si la tabla no existe o la base falla, usa un respaldo en memoria por instancia.
 */

export const MAX_FAILURES = 5;
export const WINDOW_MINUTES = 15;

const WINDOW_MS = WINDOW_MINUTES * 60 * 1000;
const memoryFailures = new Map<string, number[]>();

export function clientKey(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const ip = forwarded || headers.get("x-real-ip")?.trim() || "unknown";
  return createHash("sha256").update(`micaja-login:${ip}`).digest("hex").slice(0, 32);
}

function recentMemoryFailures(key: string, now: number): number[] {
  const recent = (memoryFailures.get(key) ?? []).filter((time) => now - time < WINDOW_MS);
  memoryFailures.set(key, recent);
  return recent;
}

export type LoginLimitStatus = { blocked: false } | { blocked: true; retryAfterSeconds: number };

export async function getLoginLimitStatus(key: string): Promise<LoginLimitStatus> {
  try {
    const result = await getDatabasePool().query<{ failures: string; oldest: Date | null }>(
      `SELECT COUNT(*)::text AS failures, MIN(attempted_at) AS oldest
       FROM auth_login_attempts
       WHERE client_hash = $1 AND succeeded = FALSE
         AND attempted_at > NOW() - make_interval(mins => $2)`,
      [key, WINDOW_MINUTES]
    );
    const failures = Number(result.rows[0]?.failures ?? 0);
    if (failures < MAX_FAILURES) return { blocked: false };
    const oldest = result.rows[0]?.oldest ? new Date(result.rows[0].oldest).getTime() : Date.now();
    return { blocked: true, retryAfterSeconds: Math.max(1, Math.ceil((oldest + WINDOW_MS - Date.now()) / 1000)) };
  } catch {
    const now = Date.now();
    const recent = recentMemoryFailures(key, now);
    if (recent.length < MAX_FAILURES) return { blocked: false };
    return { blocked: true, retryAfterSeconds: Math.max(1, Math.ceil((recent[0] + WINDOW_MS - now) / 1000)) };
  }
}

export async function recordLoginAttempt(key: string, succeeded: boolean): Promise<void> {
  if (succeeded) memoryFailures.delete(key);
  else recentMemoryFailures(key, Date.now()).push(Date.now());

  try {
    const pool = getDatabasePool();
    if (succeeded) {
      await pool.query("DELETE FROM auth_login_attempts WHERE client_hash = $1", [key]);
    } else {
      await pool.query("INSERT INTO auth_login_attempts (client_hash, succeeded) VALUES ($1, FALSE)", [key]);
    }
    await pool.query("DELETE FROM auth_login_attempts WHERE attempted_at < NOW() - INTERVAL '1 day'");
  } catch {
    // El respaldo en memoria ya registró el intento.
  }
}
