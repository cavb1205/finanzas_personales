// Tasas de cambio referenciales desde una API gratuita sin llave (se actualiza una vez al día).

export type UsdRates = { clp: number; cop: number; updatedAt: string };

const ENDPOINT = "https://open.er-api.com/v6/latest/USD";

export function toUsd(amount: number, perUsd: number): number {
  return perUsd > 0 ? amount / perUsd : 0;
}

export function parseUsdRates(data: unknown): UsdRates | null {
  const payload = data as { result?: string; rates?: Record<string, number>; time_last_update_utc?: string } | null;
  const clp = payload?.rates?.CLP;
  const cop = payload?.rates?.COP;
  if (payload?.result !== "success" || !(clp && clp > 0) || !(cop && cop > 0)) return null;
  const updated = payload.time_last_update_utc ? new Date(payload.time_last_update_utc) : null;
  return { clp, cop, updatedAt: updated && !Number.isNaN(updated.getTime()) ? updated.toISOString() : "" };
}

export async function getUsdRates(): Promise<UsdRates | null> {
  const response = await fetch(ENDPOINT, { next: { revalidate: 6 * 60 * 60 }, signal: AbortSignal.timeout(5000) });
  if (!response.ok) throw new Error(`Tasas de cambio: HTTP ${response.status}`);
  const rates = parseUsdRates(await response.json());
  if (!rates) throw new Error("Tasas de cambio: respuesta inválida");
  return rates;
}
