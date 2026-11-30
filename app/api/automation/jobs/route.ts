import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/server-auth";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const user = await getAuthenticatedUser(request);
  if (!user) return NextResponse.json({ error: "تکایە بچۆ ژوورەوە." }, { status: 401 });
  if (!process.env.SOCIAL_ADMIN_USER_ID || user.id !== process.env.SOCIAL_ADMIN_USER_ID) {
    return NextResponse.json({ jobs: [] });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return NextResponse.json({ error: "Supabase ڕێکنەخراوە." }, { status: 503 });

  const endpoint = new URL("/rest/v1/automation_jobs", url);
  endpoint.searchParams.set("select", "id,title,content,status,publish_mode,scheduled_at,sent_at,last_error");
  endpoint.searchParams.set("user_id", `eq.${user.id}`);
  endpoint.searchParams.set("order", "scheduled_at.desc");
  endpoint.searchParams.set("limit", "100");

  try {
    const response = await fetch(endpoint.toString(), {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
      cache: "no-store",
      signal: AbortSignal.timeout(10000)
    });
    const jobs = await response.json().catch(() => null);
    if (!response.ok || !Array.isArray(jobs)) {
      return NextResponse.json({ error: "هێنانی مێژووی فەرمانەکانی AI سەرکەوتوو نەبوو." }, { status: 502 });
    }
    return NextResponse.json({ jobs });
  } catch {
    return NextResponse.json({ error: "پەیوەندی بە داتابەیسی ئەرکەکان سەرکەوتوو نەبوو." }, { status: 502 });
  }
}
