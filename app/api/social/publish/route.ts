import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rate-limit";
import { getAuthenticatedUser } from "@/lib/server-auth";

export const runtime = "nodejs";

// Publishing is restricted to the configured office owner and Telegram only.
const allowed = new Set(["telegram"]);

export async function POST(request: NextRequest) {
  if (Number(request.headers.get("content-length") || 0) > 12_288) {
    return NextResponse.json({ error: "داواکاریی پۆست زۆر گەورەیە." }, { status: 413 });
  }

  const user = await getAuthenticatedUser(request);
  if (!user) return NextResponse.json({ error: "تکایە بچۆ ژوورەوە." }, { status: 401 });

  const rate = checkRateLimit(request, "social-publish", 5, 60_000, user.id);
  if (!rate.allowed) return NextResponse.json({ error: "داواکارییەکان زۆرن؛ کەمێک چاوەڕێ بکە." }, { status: 429 });

  const adminUserId = process.env.SOCIAL_ADMIN_USER_ID;
  if (!adminUserId || user.id !== adminUserId) {
    return NextResponse.json({ error: "بڵاوکردنەوە تەنها بۆ بەڕێوەبەری ئۆفیس ڕێگەپێدراوە." }, { status: 403 });
  }

  let body: unknown;
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: "فۆرماتی داواکاری دروست نییە." }, { status: 400 }); }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "ناوەڕۆک دروست نییە." }, { status: 400 });
  }

  const payload = body as { text?: unknown; platforms?: unknown };
  const text = typeof payload.text === "string" ? payload.text.trim() : "";
  const requestedPlatforms = Array.isArray(payload.platforms) ? payload.platforms : [];
  const platforms = requestedPlatforms.filter((p): p is string => typeof p === "string" && allowed.has(p));

  if (!text || text.length > 4096 || platforms.length !== 1 || requestedPlatforms.length !== 1) {
    return NextResponse.json({ error: "تەنها پۆستی Telegram ڕێگەپێدراوە؛ دەقەکە نابێت لە ٤٠٩٦ پیت زیاتر بێت." }, { status: 400 });
  }

  // Free direct route: Telegram Bot API. Keep the bot token and destination server-side.
  const telegramToken = process.env.TELEGRAM_BOT_TOKEN;
  const telegramChatId = process.env.TELEGRAM_CHAT_ID;
  if (telegramToken && telegramChatId) {
    try {
      const upstream = await fetch(`https://api.telegram.org/bot${telegramToken}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: telegramChatId,
          text,
          disable_web_page_preview: true
        }),
        cache: "no-store",
        signal: AbortSignal.timeout(20_000)
      });
      const data = await upstream.json().catch(() => ({}));
      if (!upstream.ok || data?.ok !== true) {
        const message = typeof data?.description === "string" ? data.description : "Telegram پەیامەکەی وەرنەگرت.";
        return NextResponse.json({ error: message }, { status: 502 });
      }
      return NextResponse.json({ ok: true, provider: "telegram-bot-api", messageId: data?.result?.message_id ?? null });
    } catch {
      return NextResponse.json({ error: "پەیوەندی بە Telegram سەرکەوتوو نەبوو." }, { status: 502 });
    }
  }

  // Existing Upload-Post integration remains as a compatibility fallback.
  const apiKey = process.env.UPLOAD_POST_API_KEY;
  const profile = process.env.UPLOAD_POST_PROFILE;
  if (!apiKey || !profile) {
    return NextResponse.json({
      error: "بۆ بڵاوکردنەوەی خۆڕایی TELEGRAM_BOT_TOKEN و TELEGRAM_CHAT_ID زیاد بکە؛ یان Upload-Post API Key و Profile دابنێ."
    }, { status: 503 });
  }

  try {
    const form = new FormData();
    form.set("user", profile);
    form.set("title", text);
    form.append("platform[]", "telegram");
    const upstream = await fetch("https://api.upload-post.com/api/upload_text", {
      method: "POST",
      headers: { Authorization: `Apikey ${apiKey}` },
      body: form,
      cache: "no-store",
      signal: AbortSignal.timeout(25_000)
    });
    const data = await upstream.json().catch(() => ({}));
    if (!upstream.ok) {
      const message = typeof data?.message === "string" ? data.message : typeof data?.error === "string" ? data.error : "Upload-Post پۆستەکەی قبووڵ نەکرد.";
      return NextResponse.json({ error: message }, { status: upstream.status >= 400 && upstream.status < 500 ? upstream.status : 502 });
    }
    return NextResponse.json({ ok: true, provider: "upload-post", details: data });
  } catch {
    return NextResponse.json({ error: "پەیوەندی بە خزمەتگوزاریی سۆشیال سەرکەوتوو نەبوو." }, { status: 502 });
  }
}
