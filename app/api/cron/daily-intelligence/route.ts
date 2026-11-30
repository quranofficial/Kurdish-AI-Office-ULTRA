import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 60;

function splitTelegramMessage(value: string, limit = 3900): string[] {
  const chunks: string[] = [];
  let remaining = value.trim();
  while (remaining.length > limit) {
    let cut = remaining.lastIndexOf("\n", limit);
    if (cut < Math.floor(limit * 0.55)) cut = limit;
    chunks.push(remaining.slice(0, cut).trim());
    remaining = remaining.slice(cut).trim();
  }
  if (remaining) chunks.push(remaining);
  return chunks;
}

async function sendTelegram(text: string, token: string, chatId: string) {
  for (const chunk of splitTelegramMessage(text)) {
    const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text: chunk, disable_web_page_preview: true }),
      cache: "no-store",
      signal: AbortSignal.timeout(15000)
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || data?.ok !== true) {
      throw new Error(typeof data?.description === "string" ? data.description : "Telegram sendMessage failed");
    }
  }
}

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const authorization = request.headers.get("authorization");
  if (!secret || authorization !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const telegramToken = process.env.TELEGRAM_BOT_TOKEN;
  const telegramChatId = process.env.TELEGRAM_CHAT_ID;
  const geminiKey = process.env.GEMINI_API_KEY;
  if (!telegramToken || !telegramChatId || !geminiKey) {
    return NextResponse.json({
      error: "Missing required environment variables",
      required: ["GEMINI_API_KEY", "TELEGRAM_BOT_TOKEN", "TELEGRAM_CHAT_ID", "CRON_SECRET"]
    }, { status: 503 });
  }

  const now = new Date();
  const dateLabel = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Baghdad", dateStyle: "full", timeStyle: "short"
  }).format(now);

  try {
    const prompt = `ئەمڕۆ ${dateLabel} ـە بە کاتی عێراق. وەک تیمێکی ١٢ ئەجێنتی پسپۆڕی Kurdish AI Office ULTRA کار بکە و ڕاپۆرتێکی ڕۆژانەی ورد بە کوردیی سۆرانی ئامادە بکە.

لە Google Search بەکاربهێنە و تەنها گۆڕانکاری و هەواڵە گرنگەکانی ٢٤ کاتژمێری ڕابردوو بدۆزەرەوە. بەرواری هەر سەرچاوەیەک بپشکنە؛ هەواڵی کۆن وەک نوێ مەخەرەڕوو. ئەگەر بابەتێک پشتڕاست نەکراوە، بە ڕوونی بڵێ. هیچ سەرچاوە یان لینکێک دروست مەکە.

ڕاپۆرتەکە بە ١٢ بەشی کورت و بەسوود دابەش بکە:
١) AI و مۆدێلە نوێکان
٢) مۆبایل، Android و iOS
٣) ئەپ و وێبسایت و SaaS
٤) ئاسایشی سایبەری و هاک
٥) زانست و داهێنان
٦) ڕۆبۆت و ئۆتۆماتیک
٧) بازاڕ، زێڕ و دارایی
٨) کوردستان و عێراق
٩) سۆشیال میدیا و پلاتفۆرمەکان
١٠) بزنس و دەرفەتی داهاتوو
١١) گەیم، ڤیدیۆ و میدیا
١٢) بیرۆکە و پێشنیاری نوێ بۆ Kurdish AI Office ULTRA

لە هەر بەشێکدا تەنها ئەگەر زانیاریی گرنگ هەبوو ١ تا ٣ خاڵ بنووسە؛ ئەگەر هیچ نوێیەکی پشتڕاستکراو نییە، بنووسە «هیچ نوێکارییەکی پشتڕاستکراوی گرنگ نەدۆزرایەوە». بۆ هەر خاڵێک ناونیشان، پوختە، بۆچی گرنگە، بەروار و لینکی ڕاستەوخۆی سەرچاوە بنووسە.

لە کۆتاییدا: ٣ دەرفەتی گرنگ، ٣ ئاگاداری/مەترسی، و ٣ پێشنیاری کردارپێکراو بنووسە. تەنها ئەو بابەتانە بنووسە کە سەرچاوەیان هەیە. ڕاپۆرتەکە بە شێوەیەکی خوێندنەوەی ئاسان و بێ دووبارەکردنەوە بنووسە.`;

    const response = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": geminiKey },
      body: JSON.stringify({
        model: process.env.GEMINI_MODEL || "gemini-3.8-flash",
        input: prompt,
        store: false,
        tools: [{ type: "google_search" }],
        generation_config: { thinking_level: "low", max_output_tokens: 7000 }
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(45000)
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const message = data?.error?.message || `Gemini HTTP ${response.status}`;
      await sendTelegram(`⚠️ Kurdish AI Office ULTRA\nڕاپۆرتی ڕۆژانە دروست نەکرا.\nهۆکار: ${String(message).slice(0, 700)}\nکات: ${dateLabel}`, telegramToken, telegramChatId);
      return NextResponse.json({ error: "Research provider failed", detail: String(message).slice(0, 500) }, { status: 502 });
    }

    const report = Array.isArray(data?.steps)
      ? data.steps.filter((step: { type?: string }) => step.type === "model_output")
          .flatMap((step: { content?: Array<{ type?: string; text?: string }> }) =>
            (step.content || []).filter(part => part.type === "text").map(part => part.text || ""))
          .join("\n").trim()
      : "";

    if (!report) throw new Error("Gemini returned an empty report");
    await sendTelegram(`🧠 Kurdish AI Office ULTRA\n📅 ڕاپۆرتی زیرەکیی ڕۆژانە\n🕘 ${dateLabel}\n\n${report}`, telegramToken, telegramChatId);

    return NextResponse.json({ ok: true, sent: true, generatedAt: now.toISOString(), reportCharacters: report.length });
  } catch (error) {
    const detail = error instanceof Error ? error.message : "Unknown error";
    try {
      await sendTelegram(`🚨 Kurdish AI Office ULTRA\nهەڵە لە ڕاپۆرتی ڕۆژانەدا.\nهۆکار: ${detail.slice(0, 700)}\nکات: ${dateLabel}`, telegramToken, telegramChatId);
    } catch {}
    return NextResponse.json({ error: "Daily intelligence job failed", detail: detail.slice(0, 500) }, { status: 500 });
  }
}
