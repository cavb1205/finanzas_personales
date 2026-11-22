import { createHash, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { busetaIngestionSchema } from "@/lib/schemas";
import { createBusetaEntry } from "@/lib/finance/busetas";
import { FINANCE_DATA_CACHE_TAG } from "@/lib/finance";
import { revalidatePath, revalidateTag } from "next/cache";

export const runtime = "nodejs";

function tokenMatches(request: NextRequest): boolean {
  const received = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "")
    ?? request.headers.get("x-buseta-ingest-token")
    ?? "";
  if (!received) return false;
  const expectedTokens = [process.env.BUSETA_INGEST_TOKEN, process.env.BUSETA_N8N_TOKEN].filter(
    (value): value is string => Boolean(value),
  );
  return expectedTokens.some((expected) => {
    const expectedBuffer = Buffer.from(expected);
    const receivedBuffer = Buffer.from(received);
    return expectedBuffer.length === receivedBuffer.length && timingSafeEqual(expectedBuffer, receivedBuffer);
  });
}

function invalidateBusetas(): void {
  revalidateTag(FINANCE_DATA_CACHE_TAG, { expire: 0 });
  revalidatePath("/busetas");
  revalidatePath("/");
}

export async function POST(request: NextRequest) {
  if (!tokenMatches(request)) return NextResponse.json({ error: "Token de integración inválido" }, { status: 401 });
  const parsed = busetaIngestionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 422 });

  const input = parsed.data;
  const hasCompleteTrip = input.entryType !== "trip"
    || Boolean(input.vehicleCode && input.routeCode && input.fareAmount && input.fareAmount > 0
      && ((input.reportedPassengers ?? 0) > 0 || (input.registerArrival ?? 0) > (input.registerDeparture ?? 0)));
  const status = input.confidence === "high" && hasCompleteTrip ? "confirmed" : "pending_review";
  const alerts: string[] = [];
  if (input.reportedPassengers !== undefined && input.reportedPassengers !== null
    && input.registerArrival !== undefined && input.registerArrival !== null
    && input.registerDeparture !== undefined && input.registerDeparture !== null
    && input.registerArrival > input.registerDeparture
    && input.reportedPassengers !== input.registerArrival - input.registerDeparture) {
    alerts.push("Pasajeros escritos no coinciden con la diferencia de registros; se usó el cálculo de registros.");
  }

  try {
    const result = await createBusetaEntry({
      ...input,
      status,
      sourceSystem: "whatsapp",
      rawPayload: input.rawPayload ?? input,
    });
    invalidateBusetas();
    return NextResponse.json({
      ok: true,
      duplicate: result.duplicate,
      reviewRequired: result.entry.status === "pending_review",
      alerts,
      entry: result.entry,
      requestHash: createHash("sha256").update(input.sourceEventId).digest("hex").slice(0, 16),
    }, { status: result.duplicate ? 200 : 201 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "No se pudo guardar el reporte" }, { status: 422 });
  }
}
