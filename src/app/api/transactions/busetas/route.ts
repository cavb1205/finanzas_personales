import { NextRequest, NextResponse } from "next/server";
import { checkAuth, unauthorizedResponse } from "@/lib/auth";
import { busetaSchema, mutationRequestSchema } from "@/lib/schemas";
import { appendRow, updateRow, deleteRow, verifyRow } from "@/lib/sheets-write";
import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";
import { SHEETS_CACHE_TAG } from "@/lib/sheets";
import { BUSETA_CUTOFF_DATE, createBusetaEntry } from "@/lib/finance/busetas";

const SHEET = "CONTROL BUSETAS";

function busetaToRow(d: z.infer<typeof busetaSchema>): string[] {
  return [
    d.fecha,
    d.buseta,
    d.ruta,
    "", // col D — empty (cols D-E unused per parser: pasajeros is col F = index 5)
    "", // col E
    String(d.pasajeros),
    String(d.precioPasaje),
    String(d.brutoTotal),
    String(d.acpm),
    String(d.basico),
    String(d.varios),
    String(d.montajeLlanta),
    String(d.otros),
    String(d.totalGastos),
    String(d.netoTotal),
    d.nota,
  ];
}

function revalidate() {
  revalidateTag(SHEETS_CACHE_TAG, { expire: 0 });
  revalidatePath("/busetas");
  revalidatePath("/");
}

function toIsoDate(value: string): string | null {
  const match = value.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  return match ? `${match[3]}-${match[2].padStart(2, "0")}-${match[1].padStart(2, "0")}` : null;
}

export async function POST(request: NextRequest) {
  if (!checkAuth(request)) return unauthorizedResponse();
  const body = await request.json().catch(() => null);
  const parsed = busetaSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  const occurredOn = toIsoDate(parsed.data.fecha);
  if (occurredOn && occurredOn >= BUSETA_CUTOFF_DATE) {
    const entry = await createBusetaEntry({
      occurredOn,
      entryType: "trip",
      vehicleCode: parsed.data.buseta,
      routeCode: parsed.data.ruta || null,
      reportedPassengers: parsed.data.pasajeros,
      fareAmount: parsed.data.precioPasaje,
      grossAmount: parsed.data.brutoTotal,
      acpmAmount: parsed.data.acpm,
      basicoAmount: parsed.data.basico,
      variosAmount: parsed.data.varios,
      montajeLlantaAmount: parsed.data.montajeLlanta,
      otrosAmount: parsed.data.otros,
      status: "confirmed",
      confidence: "high",
      notes: parsed.data.nota,
      sourceSystem: "manual",
    });
    revalidatePath("/busetas");
    return NextResponse.json({ ok: true, entry: entry.entry }, { status: 201 });
  }
  await appendRow(SHEET, busetaToRow(parsed.data));
  revalidate();
  return NextResponse.json({ ok: true });
}

export async function PUT(request: NextRequest) {
  if (!checkAuth(request)) return unauthorizedResponse();
  const body = await request.json().catch(() => null);
  const parsed = busetaSchema.merge(mutationRequestSchema).safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  const { rowIndex, fingerprint, ...data } = parsed.data;
  await verifyRow(SHEET, rowIndex, fingerprint);
  await updateRow(SHEET, rowIndex, busetaToRow(data));
  revalidate();
  return NextResponse.json({ ok: true });
}

export async function DELETE(request: NextRequest) {
  if (!checkAuth(request)) return unauthorizedResponse();
  const body = await request.json().catch(() => null);
  const parsed = mutationRequestSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  const { rowIndex, fingerprint } = parsed.data;
  await verifyRow(SHEET, rowIndex, fingerprint);
  await deleteRow(SHEET, rowIndex);
  revalidate();
  return NextResponse.json({ ok: true });
}
