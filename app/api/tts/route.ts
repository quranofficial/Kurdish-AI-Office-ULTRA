import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const rate = checkRateLimit(request, "tts", 5);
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
    const body = await request.json();
    const text = typeof body.text === "string" ? body.text.trim() : "";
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
      cache: "no-store"
    });

    if (!upstream.ok) {
      const detail = await upstream.text();
      return NextResponse.json(
        { error: "KurdishTTS داواکارییەکەی قبووڵ نەکرد.", detail: detail.slice(0, 300) },
        { status: upstream.status }
      );
    }

    const audio = await upstream.arrayBuffer();
    return new NextResponse(audio, {
      status: 200,
      headers: {
        "Content-Type": upstream.headers.get("content-type") || "audio/wav",
        "Cache-Control": "no-store"
      }
    });
  } catch {
    return NextResponse.json({ error: "هەڵەیەک لە دروستکردنی دەنگ ڕوویدا." }, { status: 500 });
  }
}
