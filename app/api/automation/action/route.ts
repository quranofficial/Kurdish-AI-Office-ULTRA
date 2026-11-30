import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/server-auth";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const user = await getAuthenticatedUser(request);
  if (!user) return NextResponse.json({ error: "تکایە بچۆ ژوورەوە." }, { status: 401 });
  if (!process.env.SOCIAL_ADMIN_USER_ID || user.id !== process.env.SOCIAL_ADMIN_USER_ID) {
    return NextResponse.json({ error: "دەسەڵاتی ئەم کردارەت نییە." }, { status: 403 });
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return NextResponse.json({ error: "Supabase ڕێکنەخراوە." }, { status: 503 });
  let body: { id?: unknown; action?: unknown };
  try { body = await request.json(); } catch { return NextResponse.json({ error: "فۆرماتی داواکاری دروست نییە." }, { status: 400 }); }
  if (typeof body.id !== "string" || !/^[0-9a-f-]{36}$/i.test(body.id) || !["approve", "cancel"].includes(String(body.action))) {
    return NextResponse.json({ error: "فەرمانی نادروستە." }, { status: 400 });
  }
  const status = body.action === "approve" ? "scheduled" : "cancelled";
  const response = await fetch(`${url.replace(/\/$/, "")}/rest/v1/automation_jobs?id=eq.${body.id}&user_id=eq.${user.id}&status=eq.awaiting_approval`, {
    method: "PATCH",
    headers: {
      apikey: key,
      Authorization: request.headers.get("authorization") || "",
      "Content-Type": "application/json",
      Prefer: "return=representation"
    },
    body: JSON.stringify({ status }),
    cache: "no-store",
    signal: AbortSignal.timeout(10000)
  });
  const rows = await response.json().catch(() => []);
  if (!response.ok || !Array.isArray(rows)) return NextResponse.json({ error: "گۆڕینی دۆخی ئەرک سەرکەوتوو نەبوو." }, { status: 502 });
  if (!rows.length) return NextResponse.json({ error: "ئەم ئەرکە نەدۆزرایەوە یان پێشتر گۆڕدراوە." }, { status: 404 });
  return NextResponse.json({ ok: true, status, message: status === "scheduled" ? "پۆستەکە پەسەند کرا و خشتە کرا." : "ئەرکەکە هەڵوەشێنرایەوە." });
}
