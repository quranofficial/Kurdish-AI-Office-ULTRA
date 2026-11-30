import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/server-auth";

export const runtime = "nodejs";
export const maxDuration = 45;

type ParsedCommand = {
  intent?: string;
  title?: string;
  topic?: string;
  content?: string;
  scheduledAt?: string | null;
  publishMode?: "auto" | "approval";
  needsClarification?: boolean;
  clarificationQuestion?: string;
};

function extractJson(value: string): ParsedCommand | null {
  const start = value.indexOf("{");
  const end = value.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try { return JSON.parse(value.slice(start, end + 1)) as ParsedCommand; }
  catch { return null; }
}

export async function POST(request: NextRequest) {
  if (Number(request.headers.get("content-length") || 0) > 12_288) {
    return NextResponse.json({ error: "داواکارییەکە زۆر گەورەیە." }, { status: 413 });
  }
  const user = await getAuthenticatedUser(request);
  if (!user) return NextResponse.json({ error: "تکایە بچۆ ژوورەوە." }, { status: 401 });

  const adminId = process.env.SOCIAL_ADMIN_USER_ID;
  if (!adminId || user.id !== adminId) {
    return NextResponse.json({ error: "فەرمانەکانی بڵاوکردنەوە تەنها بۆ خاوەنی ئۆفیس چالاکن." }, { status: 403 });
  }

  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const geminiKey = process.env.GEMINI_API_KEY;
  if (!publishableKey || !supabaseUrl || !geminiKey) {
    return NextResponse.json({ error: "ڕێکخستنی Gemini یان Supabase تەواو نییە." }, { status: 503 });
  }

  let body: { message?: unknown };
  try { body = await request.json(); } catch { return NextResponse.json({ error: "فۆرماتی داواکاری دروست نییە." }, { status: 400 }); }
  const message = typeof body.message === "string" ? body.message.trim() : "";
  if (!message || message.length > 4000) return NextResponse.json({ error: "فەرمانەکە بەتاڵە یان زۆر درێژە." }, { status: 400 });

  const now = new Date();
  const localNow = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Baghdad", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23"
  }).format(now);

  try {
    const response = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": geminiKey },
      body: JSON.stringify({
        model: process.env.GEMINI_MODEL || "gemini-3.8-flash",
        store: false,
        input: `ئێستا کاتی عێراقە: ${localNow} (Asia/Baghdad, UTC+3).
فەرمانی بەکارهێنەر: ${message}

تەنها فەرمانەکانی پۆستی Telegram بناسەوە. وەڵامی تەنها JSON بێت، بێ markdown:
{
 "intent":"schedule_telegram_post" یان "none",
 "title":"ناونیشانی کورت",
 "topic":"بابەتی پۆست",
 "content":"دەقی تەواوی پۆست بە کوردیی سۆرانی",
 "scheduledAt":"ISO-8601 UTC timestamp یان null بۆ ئێستا",
 "publishMode":"auto" یان "approval",
 "needsClarification":true یان false,
 "clarificationQuestion":"پرسیاری کوردی ئەگەر زانیاری گرنگ کەمە"
}
یاساکان:
- ئەگەر داواکارییەکە پۆستی Telegram یان خشتەکردنی پۆست نییە، intent=none.
- کاتەکانی وەک سبەی، ئەمشەو، ١١ شەو بە کاتی Asia/Baghdad وەربگرە و scheduledAt بە ISO UTC بنووسە.
- ئەگەر بەکارهێنەر بە ڕوونی فەرمانی ناردن/بڵاوکردنەوەی خۆکار دا، publishMode=auto.
- ئەگەر داوای ئامادەکردن، پێداچوونەوە، یان پەسەندکردنی پێش ناردن کرد، publishMode=approval.
- لە کاتی گوماندا publishMode=approval.
- ئەگەر بابەت دیار نییە و ناتوانیت لە فەرمانەکەوە دەقێکی دروست ئامادە بکەیت، needsClarification=true و تەنها یەک پرسیاری ڕوون بنووسە.
- ئەگەر بابەت دیارە، دەقی کورت و ڕاستگۆیانە دروست بکە؛ هیچ هەواڵ یان ڕووداوێکی ساختە مەخە ناو پۆست.
- زمان هەمیشە کوردیی سۆرانی بێت.`,
        generation_config: { thinking_level: "low", max_output_tokens: 1200 }
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(30000)
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) return NextResponse.json({ error: data?.error?.message || "Gemini فەرمانەکەی شیکردنەوە نەکرد." }, { status: 502 });
    const raw = Array.isArray(data?.steps)
      ? data.steps.filter((step: { type?: string }) => step.type === "model_output")
          .flatMap((step: { content?: Array<{ type?: string; text?: string }> }) => (step.content || []).filter(part => part.type === "text").map(part => part.text || ""))
          .join("\n")
      : "";
    const parsed = extractJson(raw);
    if (!parsed || parsed.intent !== "schedule_telegram_post") return NextResponse.json({ handled: false });
    if (parsed.needsClarification || !parsed.content?.trim()) {
      return NextResponse.json({
        handled: true,
        answer: parsed.clarificationQuestion?.trim() || "تکایە بابەتی پۆستەکە دیاری بکە."
      });
    }

    const hasFutureCue = /(سبەی|ئەمشەو|دوای|دواتر|پاش|هەفتەی داهاتوو|tomorrow|tonight|next week|later)/i.test(message);
    if (hasFutureCue && !parsed.scheduledAt) {
      return NextResponse.json({ handled: true, answer: "کاتەکە بە دڵنیایی دیاری نەکرا. تکایە بەروار و کاتی ورد بنووسە." });
    }
    const scheduledAt = parsed.scheduledAt ? new Date(parsed.scheduledAt) : new Date();
    if (Number.isNaN(scheduledAt.getTime()) || scheduledAt.getTime() < Date.now() - 60_000 || scheduledAt.getTime() > Date.now() + 90 * 24 * 60 * 60 * 1000) {
      return NextResponse.json({ handled: true, answer: "کاتی داواکراو دروست نییە یان لە ٩٠ ڕۆژ زیاتر دوورە. تکایە کاتێکی تر دیاری بکە." });
    }

    const publishMode = parsed.publishMode === "auto" ? "auto" : "approval";
    const status = publishMode === "auto" ? "scheduled" : "awaiting_approval";
    const insertResponse = await fetch(`${supabaseUrl.replace(/\/$/, "")}/rest/v1/automation_jobs`, {
      method: "POST",
      headers: {
        apikey: publishableKey,
        Authorization: request.headers.get("authorization") || "",
        "Content-Type": "application/json",
        Prefer: "return=representation"
      },
      body: JSON.stringify({
        user_id: user.id,
        title: (parsed.title || parsed.topic || "پۆستی Telegram").slice(0, 240),
        content: parsed.content.trim().slice(0, 4096),
        publish_mode: publishMode,
        status,
        scheduled_at: scheduledAt.toISOString()
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(10000)
    });
    const inserted = await insertResponse.json().catch(() => []);
    if (!insertResponse.ok || !Array.isArray(inserted) || !inserted[0]?.id) {
      return NextResponse.json({ error: "تۆمارکردنی ئەرک لە Supabase سەرکەوتوو نەبوو. پشکنینی خشتەی automation_jobs بکە." }, { status: 502 });
    }
    return NextResponse.json({
      handled: true,
      jobId: inserted[0].id,
      status,
      publishMode,
      scheduledAt: scheduledAt.toISOString(),
      answer: publishMode === "auto"
        ? `پۆستەکە خۆکارانە بۆ Telegram خشتە کرا بۆ ${new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Baghdad", dateStyle: "medium", timeStyle: "short" }).format(scheduledAt)} بە کاتی عێراق.`
        : `پۆستەکە ئامادە کرا. بۆ ناردن/خشتەکردنی، تکایە پەسەندی بکە. کات: ${new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Baghdad", dateStyle: "medium", timeStyle: "short" }).format(scheduledAt)} بە کاتی عێراق.`
    });
  } catch {
    return NextResponse.json({ error: "هەڵەیەک لە شیکردنەوەی فەرمانەکەدا ڕوویدا." }, { status: 500 });
  }
}
