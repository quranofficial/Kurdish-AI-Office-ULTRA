import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rate-limit";
import { getAuthenticatedUser } from "@/lib/server-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const locations = new Set(["erbil", "duhok", "sulaymaniah", "kirkuk", "baghdad"]);
let marketCache: { location: string; expiresAt: number; payload: Record<string, unknown> } | null = null;
const items = [
  { id: 2, key: "gold21", label: "زێڕی ٢١ عەیار" },
  { id: 3, key: "gold24", label: "زێڕی ٢٤ عەیار" },
  { id: 5, key: "usd100", label: "١٠٠ دۆلار" },
  { id: 6, key: "eur100", label: "١٠٠ یۆرۆ" },
  { id: 7, key: "gbp100", label: "١٠٠ پاوەند" },
  { id: 8, key: "try100", label: "١٠٠ لیرەی تورکی" }
] as const;

export async function GET(request: NextRequest) {
  const user = await getAuthenticatedUser(request);
  if (!user) return NextResponse.json({ error: "تکایە بچۆ ژوورەوە." }, { status: 401 });
  const rate = checkRateLimit(request, "market", 2, 60_000, user.id);
  if (!rate.allowed) return NextResponse.json({ error: "داواکاری زۆرە؛ کەمێک چاوەڕێ بکە." }, { status: 429 });

  const requested = (new URL(request.url).searchParams.get("location") || "erbil").toLowerCase();
  const location = locations.has(requested) ? requested : "erbil";
  if (marketCache && marketCache.location === location && marketCache.expiresAt > Date.now()) {
    return NextResponse.json(marketCache.payload, { headers: { "Cache-Control": "no-store", "X-Market-Cache": "HIT" } });
  }

  const results = await Promise.all(items.map(async item => {
    try {
      const url = new URL("https://dinarlive.com/api/v2/get-price");
      url.searchParams.set("id", String(item.id));
      url.searchParams.set("location", location);
      const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(8000) });
      if (!response.ok) return { ...item, ok: false, value: null, created_at: null };
      const data = await response.json();
      const value = Number(data?.value);
      if (!Number.isFinite(value) || value <= 0) return { ...item, ok: false, value: null, created_at: null };
      return { ...item, ok: true, value, created_at: typeof data.created_at === "string" ? data.created_at : null };
    } catch {
      return { ...item, ok: false, value: null, created_at: null };
    }
  }));

  const payload = {
    provider: "Dinarlive",
    location,
    currency: "IQD",
    note: "بەهای نیشاندراو هەمان بەهای API ـی سەرچاوەیە؛ یەکەی گرام/مثقال لە دۆکیومێنتی سەرچاوەدا دیاری نەکراوە، بۆیە لێرەدا یەکەی نادروست پێوە نالکێندرێت.",
    checkedAt: new Date().toISOString(),
    results
  };
  marketCache = { location, expiresAt: Date.now() + 60_000, payload };
  return NextResponse.json(payload, { headers: { "Cache-Control": "no-store", "X-Market-Cache": "MISS" } });
}
