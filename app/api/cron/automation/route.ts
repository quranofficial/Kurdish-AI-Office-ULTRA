import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 30;

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!url || !serviceKey || !token || !chatId) {
    return NextResponse.json({ error: "Missing SUPABASE_SERVICE_ROLE_KEY or Telegram configuration" }, { status: 503 });
  }

  const headers = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, "Content-Type": "application/json" };
  const dueUrl = `${url.replace(/\/$/, "")}/rest/v1/automation_jobs?status=eq.scheduled&scheduled_at=lte.${encodeURIComponent(new Date().toISOString())}&select=id,title,content&order=scheduled_at.asc&limit=10`;
  const dueResponse = await fetch(dueUrl, { headers, cache: "no-store", signal: AbortSignal.timeout(10000) });
  const due = await dueResponse.json().catch(() => []);
  if (!dueResponse.ok || !Array.isArray(due)) return NextResponse.json({ error: "Could not load scheduled jobs" }, { status: 502 });

  let sent = 0;
  let failed = 0;
  for (const job of due as Array<{ id: string; title: string; content: string }>) {
    const claim = await fetch(`${url.replace(/\/$/, "")}/rest/v1/automation_jobs?id=eq.${job.id}&status=eq.scheduled`, {
      method: "PATCH", headers: { ...headers, Prefer: "return=representation" },
      body: JSON.stringify({ status: "processing" }), cache: "no-store", signal: AbortSignal.timeout(8000)
    });
    const claimed = await claim.json().catch(() => []);
    if (!claim.ok || !Array.isArray(claimed) || !claimed.length) continue;

    try {
      const telegram = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: chatId, text: job.content, disable_web_page_preview: true }),
        cache: "no-store", signal: AbortSignal.timeout(15000)
      });
      const result = await telegram.json().catch(() => ({}));
      if (!telegram.ok || result?.ok !== true) throw new Error(typeof result?.description === "string" ? result.description : "Telegram rejected the message");
      await fetch(`${url.replace(/\/$/, "")}/rest/v1/automation_jobs?id=eq.${job.id}&status=eq.processing`, {
        method: "PATCH", headers, body: JSON.stringify({ status: "sent", sent_at: new Date().toISOString(), last_error: null }),
        cache: "no-store", signal: AbortSignal.timeout(8000)
      });
      sent++;
    } catch (error) {
      const detail = error instanceof Error ? error.message : "Unknown Telegram error";
      await fetch(`${url.replace(/\/$/, "")}/rest/v1/automation_jobs?id=eq.${job.id}&status=eq.processing`, {
        method: "PATCH", headers, body: JSON.stringify({ status: "failed", last_error: detail.slice(0, 500) }),
        cache: "no-store", signal: AbortSignal.timeout(8000)
      });
      failed++;
    }
  }
  return NextResponse.json({ ok: true, checked: due.length, sent, failed });
}
