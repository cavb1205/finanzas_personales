import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

export const revalidate = 300;

const querySchema = z.object({
  symbols: z.string().min(1).max(600),
});

export async function GET(request: NextRequest) {
  const parsed = querySchema.safeParse({ symbols: request.nextUrl.searchParams.get("symbols") ?? "" });
  if (!parsed.success) return NextResponse.json({ prices: {} }, { status: 400 });
  const symbols = [...new Set(parsed.data.symbols.split(",").map((value) => value.trim().toUpperCase()).filter(Boolean))].slice(0, 20);
  const results = await Promise.all(symbols.map(async (symbol) => {
    try {
      const response = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1d&range=1d`, {
        headers: { "User-Agent": "Mozilla/5.0" },
        next: { revalidate: 300 },
      });
      const payload = await response.json();
      const price = payload?.chart?.result?.[0]?.meta?.regularMarketPrice;
      return typeof price === "number" ? [symbol, price] as const : null;
    } catch {
      return null;
    }
  }));
  return NextResponse.json({ prices: Object.fromEntries(results.filter((result): result is readonly [string, number] => result !== null)), fetchedAt: new Date().toISOString() });
}
