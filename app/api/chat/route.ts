import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: "کلیلی Gemini دانەنراوە. لە Vercel یان .env.local زیادیکە." }, { status: 503 });
  }

  try {
    const body = await request.json();
    const message = typeof body.message === "string" ? body.message.trim() : "";
    if (!message || message.length > 4000) {
      return NextResponse.json({ error: "تکایە پرسیارێکی دروست بنووسە (تا ٤٠٠٠ پیت)." }, { status: 400 });
    }

    const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
    const upstream = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: "تۆ یاریدەدەری Kurdish AI Office ULTRA یت. هەمیشە بە کوردیی سۆرانیی ڕوون و بەسوود وەڵام بدەرەوە. لە نرخ و هەواڵی زیندوو داوا مەکە وەک داتای ڕاستەقینە پیشان بدرێت ئەگەر سەرچاوەی نوێت نییە. ڕاوێژی دارایی بە دڵنیاییی زۆر مەدە." }]
          },
          contents: [{ role: "user", parts: [{ text: message }] }],
          generationConfig: { temperature: 0.65, maxOutputTokens: 1200 }
        }),
        cache: "no-store"
      }
    );

    const data = await upstream.json();
    if (!upstream.ok) {
      return NextResponse.json({ error: data?.error?.message || "Gemini API هەڵەیەکی گەڕاندەوە." }, { status: upstream.status });
    }
    const answer = data?.candidates?.[0]?.content?.parts
      ?.map((part: { text?: string }) => part.text || "")
      .join("\n").trim();
    if (!answer) return NextResponse.json({ error: "وەڵامێکی بەتاڵ لە AI وەرگیرا." }, { status: 502 });
    return NextResponse.json({ answer });
  } catch {
    return NextResponse.json({ error: "پەیوەندی بە AI سەرکەوتوو نەبوو." }, { status: 500 });
  }
}
