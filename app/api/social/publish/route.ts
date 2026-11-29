import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rate-limit";
import { getAuthenticatedUser } from "@/lib/server-auth";

export const runtime = "nodejs";

const allowed = new Set(["facebook", "threads", "linkedin", "x", "bluesky", "telegram", "discord", "google_business"]);

export async function POST(request: NextRequest) {
  const user = await getAuthenticatedUser(request);
  if (!user) return NextResponse.json({ error: "تکایە بچۆ ژوورەوە." }, { status: 401 });
  const rate = checkRateLimit(request, "social-publish", 5, 60_000, user.id);
  if (!rate.allowed) return NextResponse.json({ error: "داواکارییەکان زۆرن؛ کەمێک چاوەڕێ بکە." }, { status: 429 });

  const adminUserId = process.env.SOCIAL_ADMIN_USER_ID;
  if (!adminUserId || user.id !== adminUserId) {
    return NextResponse.json({ error: "بڵاوکردنەوە تەنها بۆ بەڕێوەبەری ئۆفیس ڕێگەپێدراوە." }, { status: 403 });
  }

  const apiKey = process.env.UPLOAD_POST_API_KEY;
  const profile = process.env.UPLOAD_POST_PROFILE;
  if (!apiKey || !profile) {
    return NextResponse.json({
      error: "بڵاوکردنەوە هێشتا ڕێکنەخراوە. UPLOAD_POST_API_KEY و UPLOAD_POST_PROFILE لە Vercel زیاد بکە و هەژمارە سۆشیالەکانت لە Upload-Post پەیوەست بکە."
    }, { status: 503 });
  }

  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "فۆرماتی داواکاری دروست نییە." }, { status: 400 }); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return NextResponse.json({ error: "ناوەڕۆک دروست نییە." }, { status: 400 });
  const payload = body as { text?: unknown; platforms?: unknown; publish?: unknown };
  const text = typeof payload.text === "string" ? payload.text.trim() : "";
  const platforms = Array.isArray(payload.platforms) ? payload.platforms.filter((p): p is string => typeof p === "string" && allowed.has(p)) : [];
  if (!text || text.length > 5000 || platforms.length === 0 || platforms.length > 7) {
    return NextResponse.json({ error: "دەقی پۆست و لانیکەم یەک پلاتفۆرمی دروست هەڵبژێرە." }, { status: 400 });
  }

  if (platforms.includes("facebook") && !process.env.UPLOAD_POST_FACEBOOK_PAGE_ID) {
    return NextResponse.json({ error: "بۆ پۆستی Facebook پێویستە UPLOAD_POST_FACEBOOK_PAGE_ID لە Vercel ڕێکبخرێت." }, { status: 400 });
  }

  try {
    const form = new FormData();
    form.set("user", profile);
    form.set("title", text.slice(0, 100));
    if (platforms.includes("facebook")) form.set("facebook_page_id", process.env.UPLOAD_POST_FACEBOOK_PAGE_ID!);
    for (const platform of [...new Set(platforms)]) form.append("platform[]", platform);
    const upstream = await fetch("https://api.upload-post.com/api/upload_text", {
      method: "POST",
      headers: { Authorization: `Apikey ${apiKey}` },
      body: form,
      cache: "no-store",
      signal: AbortSignal.timeout(25_000)
    });
    const data = await upstream.json().catch(() => ({}));
    if (!upstream.ok) return NextResponse.json({ error: data?.message || data?.error || "Upload-Post پۆستەکەی قبووڵ نەکرد.", provider: data }, { status: upstream.status >= 400 && upstream.status < 500 ? upstream.status : 502 });
    return NextResponse.json({ ok: true, provider: data });
  } catch {
    return NextResponse.json({ error: "پەیوەندی بە خزمەتگوزاریی سۆشیال سەرکەوتوو نەبوو." }, { status: 502 });
  }
}
