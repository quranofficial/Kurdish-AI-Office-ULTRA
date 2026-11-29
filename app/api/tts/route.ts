import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rate-limit";
import { getAuthenticatedUser } from "@/lib/server-auth";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  if (Number(request.headers.get("content-length") || 0) > 8_192) {
    return NextResponse.json({ error: "داواکاریی دەنگ زۆر گەورەیە." }, { status: 413 });
  }

  const user = await getAuthenticatedUser(request);
  if (!user) {
    return NextResponse.json({ error: "بۆ بەکارهێنانی دەنگ تکایە بچۆ ژوورەوە." }, { status: 401 });
  }

  const rate = checkRateLimit(request, "tts", 5, 60_000, user.id);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "داواکاریی دەنگ زۆرە. تکایە کەمێک چاوەڕێ بکە." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfter) } }
    );
  }

  const apiKey = process.env.KURDISH_TTS_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: "کلیلی KurdishTTS دانەنراوە." }, { status: 503 });
  }

  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "فۆرماتی داواکاریی دەنگ دروست نییە." }, { status: 400 });
    }
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ error: "ناوەڕۆکی داواکاریی دەنگ دروست نییە." }, { status: 400 });
    }
    const text = typeof (body as { text?: unknown }).text === "string"
      ? (body as { text: string }).text.trim()
      : "";
    if (!text || text.length > 500) {
      return NextResponse.json({ error: "دەق پێویستە و نابێت لە ٥٠٠ پیت زیاتر بێت." }, { status: 400 });
    }

    const upstream = await fetch("https://www.kurdishtts.com/api/tts-proxy", {
      method: "POST",
      headers: { "x-api-key": apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        text,
        speaker_id: process.env.KURDISH_TTS_SPEAKER_ID || "sorani_85",
        model_version: process.env.KURDISH_TTS_MODEL_VERSION || "v3"
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(25_000)
    });

    if (!upstream.ok) {
      return NextResponse.json(
        { error: upstream.status === 429
          ? "خزمەتگوزاریی دەنگ داواکاریی زۆری وەرگرتووە؛ تکایە دواتر هەوڵ بدەرەوە."
          : "خزمەتگوزاریی KurdishTTS ئێستا ناتوانێت دەنگ دروست بکات." },
        { status: upstream.status === 429 ? 429 : 502 }
      );
    }

    const contentType = upstream.headers.get("content-type") || "audio/wav";
    if (!contentType.toLowerCase().startsWith("audio/")) {
      return NextResponse.json({ error: "KurdishTTS فایلێکی دەنگی دروست نەکرد." }, { status: 502 });
    }
    const audio = await upstream.arrayBuffer();
    if (audio.byteLength > 10 * 1024 * 1024) {
      return NextResponse.json({ error: "فایلی دەنگ زۆر گەورەیە." }, { status: 502 });
    }
    return new NextResponse(audio, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "no-store"
      }
    });
  } catch (error) {
    const timedOut = error instanceof Error && error.name === "TimeoutError";
    return NextResponse.json(
      { error: timedOut ? "خزمەتگوزاریی دەنگ کاتی زۆری برد؛ تکایە دووبارە هەوڵ بدەرەوە." : "هەڵەیەک لە دروستکردنی دەنگ ڕوویدا." },
      { status: timedOut ? 504 : 500 }
    );
  }
}
