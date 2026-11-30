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


function normalizeDigits(value: string) {
  return value.replace(/[٠-٩]/g, d => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
}

function parseRelativeSchedule(message: string, now: Date): Date | null {
  const text = normalizeDigits(message.toLowerCase());
  const numberWords: Record<string, number> = {
    یەک: 1, یەکێک: 1, دوو: 2, سێ: 3, چوار: 4, پێنج: 5,
    شەش: 6, حەوت: 7, هەشت: 8, نۆ: 9, دە: 10
  };
  const numberPattern = "(\\d+|یەکێک|یەک|دوو|سێ|چوار|پێنج|شەش|حەوت|هەشت|نۆ|دە)";
  const unitPattern = "(خولەک|خولەکی|دقیقە|کاتژمێر|کاتژمێری|ڕۆژ|ڕۆژی|هەفتە|هەفتەی)";
  const re = new RegExp("(?:دوای\\s*)?" + numberPattern + "\\s*" + unitPattern + "\\s*(?:تر|دواتر)?", "i");
  const match = text.match(re);
  if (!match) return null;
  const amount = /^\d+$/.test(match[1]) ? Number(match[1]) : numberWords[match[1]];
  if (!amount || amount < 1 || amount > 10000) return null;
  const unit = match[2];
  const milliseconds = /خولەک|دقیقە/.test(unit) ? amount * 60_000
    : /کاتژمێر/.test(unit) ? amount * 3_600_000
    : /ڕۆژ/.test(unit) ? amount * 86_400_000
    : amount * 7 * 86_400_000;
  return new Date(now.getTime() + milliseconds);
}

function baghdadWallClockToUtc(year: number, month: number, day: number, hour: number, minute: number) {
  return new Date(Date.UTC(year, month - 1, day, hour - 3, minute, 0));
}

function parseClockSchedule(message: string, now: Date): Date | null {
  const text = normalizeDigits(message.toLowerCase());
  const match = text.match(/(?:کاتژمێر|لە\s*کاتژمێر)\s*(\d{1,2})(?::(\d{2}))?\s*(بەیانی|نیوەڕۆ|ئێوارە|شەو)?/);
  if (!match) return null;
  let hour = Number(match[1]);
  const minute = Number(match[2] || 0);
  const period = match[3] || "";
  if (hour > 23 || minute > 59) return null;
  if ((period === "ئێوارە" || period === "شەو") && hour < 12) hour += 12;
  if (period === "بەیانی" && hour === 12) hour = 0;
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Baghdad", year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(now);
  const get = (type: string) => Number(parts.find(p => p.type === type)?.value || 0);
  let year = get("year"), month = get("month"), day = get("day");
  const tomorrow = /سبەی|tomorrow/.test(text);
  let candidate = baghdadWallClockToUtc(year, month, day + (tomorrow ? 1 : 0), hour, minute);
  if (!tomorrow && candidate.getTime() <= now.getTime()) {
    candidate = baghdadWallClockToUtc(year, month, day + 1, hour, minute);
  }
  return candidate;
}

function hasFutureScheduleCue(message: string) {
  const text = normalizeDigits(message.toLowerCase());
  return /(سبەی|ئەمشەو|دوای\s*\d+|\d+\s*(?:خولەک|دقیقە|کاتژمێر|ڕۆژ|هەفتە)|دواتر|پاش\s*\d+|هەفتەی داهاتوو|tomorrow|tonight|in\s+\d+\s+(?:hours?|minutes?|days?)|next week|later|کاتژمێر\s*\d)/i.test(text);
}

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

  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const geminiKey = process.env.GEMINI_API_KEY;
  if (!serviceKey || !supabaseUrl || !geminiKey) {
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
- ئەگەر بەکارهێنەر وتی «ئێستا»، «ڕاستەوخۆ»، «یەکسەر»، «بێ چاوەڕوانی»، واتە ناردنی ئێستا؛ scheduledAt=null و publishMode=auto.
- ئەگەر بەکارهێنەر ڕۆژ/کات یان ماوەیەکی داهاتووی دیاری کرد، scheduledAt بەو کاتە دیاری بکە و publishMode=auto.
- تەنها ئەگەر بەکارهێنەر بە ڕوونی وتی پێش ناردن پەسەندی وەربگرە، پێداچوونەوە بکە، یان تەنها draft ئامادە بکە، publishMode=approval.
- هەرگیز فەرمانی «ئێستا بینێرە» مەگۆڕە بۆ approval یان scheduled.
- لە کاتی نادیاریی کاتی ناردندا، ئەگەر فەرمانی ڕاستەوخۆ هەیە، scheduledAt=null بێت.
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

    // Resolve timing from the user's own wording; Gemini only drafts the post text.
    const explicitApproval = /(پێش ناردن پەسەندی|پەسەندم بکە|پێداچوونەوە بکە|تەنها ئامادەی بکە|draft only|approval required)/i.test(message);
    const explicitImmediate = /(ڕاستەوخۆ|یەکسەر|ئێستا|هەر ئێستا|بێ چاوەڕوانی|send now|right away|immediately)/i.test(message);
    const relativeSchedule = parseRelativeSchedule(message, now);
    const clockSchedule = relativeSchedule ? null : parseClockSchedule(message, now);
    const hasFutureCue = hasFutureScheduleCue(message);
    const explicitSchedule = Boolean(relativeSchedule || clockSchedule || hasFutureCue);
    const wantsImmediate = explicitImmediate && !explicitSchedule && !explicitApproval;

    if (!parsed.content?.trim() || (parsed.needsClarification && !wantsImmediate)) {
      return NextResponse.json({
        handled: true,
        answer: parsed.clarificationQuestion?.trim() || "تکایە بابەتی پۆستەکە دیاری بکە."
      });
    }

    let scheduledAt: Date;
    if (relativeSchedule || clockSchedule) {
      scheduledAt = (relativeSchedule || clockSchedule) as Date;
    } else if (explicitSchedule && parsed.scheduledAt) {
      scheduledAt = new Date(parsed.scheduledAt);
    } else if (explicitSchedule) {
      return NextResponse.json({ handled: true, answer: "کاتی داواکراو بە دڵنیایی دیاری نەکرا. تکایە بۆ نموونە بنووسە: ١٠ خولەکی تر، یان سبەی کاتژمێر ٩." });
    } else {
      scheduledAt = now;
    }

    if (Number.isNaN(scheduledAt.getTime()) || scheduledAt.getTime() < Date.now() - 60_000 || scheduledAt.getTime() > Date.now() + 90 * 24 * 60 * 60 * 1000) {
      return NextResponse.json({ handled: true, answer: "کاتی داواکراو دروست نییە یان لە ٩٠ ڕۆژ زیاتر دوورە. تکایە کاتێکی تر دیاری بکە." });
    }

    const publishMode = explicitApproval ? "approval" : "auto";
    const immediate = wantsImmediate || (!explicitSchedule && !explicitApproval);
    // Immediate jobs are claimed for direct Telegram delivery; future jobs are picked up by the scheduler.
    // Approval jobs must never be visible to the scheduled-job worker.
    const status = immediate ? "processing" : publishMode === "approval" ? "pending_approval" : "scheduled";

    const insertResponse = await fetch(`${supabaseUrl.replace(/\/$/, "")}/rest/v1/automation_jobs`, {
      method: "POST",
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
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
    if (immediate) {
      const token = process.env.TELEGRAM_BOT_TOKEN;
      const chatId = process.env.TELEGRAM_CHAT_ID;
      if (!token || !chatId) {
        await fetch(`${supabaseUrl.replace(/\/$/, "")}/rest/v1/automation_jobs?id=eq.${inserted[0].id}&status=eq.processing`, {
          method: "PATCH",
          headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, "Content-Type": "application/json" },
          body: JSON.stringify({ status: "failed", last_error: "Missing Telegram bot configuration" }),
          cache: "no-store"
        });
        return NextResponse.json({ handled: true, jobId: inserted[0].id, status: "failed", answer: "پۆستەکە تۆمار کرا، بەڵام TELEGRAM_BOT_TOKEN یان TELEGRAM_CHAT_ID دانەنراوە." });
      }
      try {
        const telegram = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ chat_id: chatId, text: parsed.content.trim().slice(0, 4096), disable_web_page_preview: true }),
          cache: "no-store",
          signal: AbortSignal.timeout(15000)
        });
        const result = await telegram.json().catch(() => ({}));
        if (!telegram.ok || result?.ok !== true) {
          throw new Error(typeof result?.description === "string" ? result.description : "Telegram rejected the message");
        }
        await fetch(`${supabaseUrl.replace(/\/$/, "")}/rest/v1/automation_jobs?id=eq.${inserted[0].id}&status=eq.processing`, {
          method: "PATCH",
          headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, "Content-Type": "application/json" },
          body: JSON.stringify({ status: "sent", sent_at: new Date().toISOString(), last_error: null }),
          cache: "no-store",
          signal: AbortSignal.timeout(8000)
        });
        return NextResponse.json({
          handled: true,
          jobId: inserted[0].id,
          status: "sent",
          publishMode,
          scheduledAt: scheduledAt.toISOString(),
          answer: "پۆستەکە ڕاستەوخۆ و بە سەرکەوتوویی بۆ Telegram نێردرا؛ چاوەڕوانی ٥ خولەک ناکات."
        });
      } catch (error) {
        const detail = error instanceof Error ? error.message : "Unknown Telegram error";
        await fetch(`${supabaseUrl.replace(/\/$/, "")}/rest/v1/automation_jobs?id=eq.${inserted[0].id}&status=eq.processing`, {
          method: "PATCH",
          headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, "Content-Type": "application/json" },
          body: JSON.stringify({ status: "failed", last_error: detail.slice(0, 500) }),
          cache: "no-store",
          signal: AbortSignal.timeout(8000)
        });
        return NextResponse.json({
          handled: true,
          jobId: inserted[0].id,
          status: "failed",
          answer: "ناردنی ڕاستەوخۆ بۆ Telegram سەرکەوتوو نەبوو: " + detail
        });
      }
    }

    return NextResponse.json({
      handled: true,
      jobId: inserted[0].id,
      status,
      publishMode,
      scheduledAt: scheduledAt.toISOString(),
      answer: publishMode === "auto"
        ? `پۆستەکە بۆ Telegram خشتە کرا بۆ ${new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Baghdad", dateStyle: "medium", timeStyle: "short" }).format(scheduledAt)} بە کاتی عێراق.`
        : `پۆستەکە ئامادە کرا. بۆ ناردن/خشتەکردنی، تکایە پەسەندی بکە. کات: ${new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Baghdad", dateStyle: "medium", timeStyle: "short" }).format(scheduledAt)} بە کاتی عێراق.`
    });
  } catch {
    return NextResponse.json({ error: "هەڵەیەک لە شیکردنەوەی فەرمانەکەدا ڕوویدا." }, { status: 500 });
  }
}
