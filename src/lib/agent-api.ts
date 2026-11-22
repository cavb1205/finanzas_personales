import { createHash, timingSafeEqual } from "node:crypto";

/**
 * Utilidades de la API de solo lectura para agentes (Jarvis vía n8n).
 * La API vive en /api/agent/*, sólo expone GET y se autentica con
 * `Authorization: Bearer <MICAJA_AGENT_TOKEN>`, independiente de la cookie de sesión.
 */

/** Compara el token recibido con MICAJA_AGENT_TOKEN en tiempo constante. */
export function agentTokenMatches(authorizationHeader: string | null, expected = process.env.MICAJA_AGENT_TOKEN): boolean {
  if (!expected || expected.length < 32) return false;
  const received = authorizationHeader?.replace(/^Bearer\s+/i, "").trim() ?? "";
  if (!received) return false;
  // Se comparan los hash para no filtrar la longitud del token esperado.
  const a = createHash("sha256").update(received).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

/** Normaliza DD/MM/YYYY, DD-MM-YYYY o YYYY-MM-DD a YYYY-MM-DD; devuelve null si no es una fecha. */
export function toIsoDate(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const local = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(trimmed);
  if (local) return `${local[3]}-${local[2].padStart(2, "0")}-${local[1].padStart(2, "0")}`;
  return null;
}

/** Mes YYYY-MM actual en una zona horaria. */
export function currentMonthKey(timeZone: string, now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit" }).formatToParts(now);
  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  return `${year}-${month}`;
}

/** Valida un parámetro YYYY-MM. */
export function parseMonthParam(value: string | null): string | null {
  return value && /^\d{4}-(0[1-9]|1[0-2])$/.test(value) ? value : null;
}

/** Valida un límite numérico entre 1 y max, con valor por defecto. */
export function parseLimit(value: string | null, fallback = 50, max = 200): number {
  const parsed = Number.parseInt(value ?? "", 10);
  if (!Number.isFinite(parsed) || parsed < 1) return fallback;
  return Math.min(parsed, max);
}
