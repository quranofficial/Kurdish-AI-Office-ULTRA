import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rate-limit";
import { getAuthenticatedUser } from "@/lib/server-auth";

export const runtime = "nodejs";
export const maxDuration = 60;

const mimeByExtension: Record<string, string> = { mp4: "video/mp4", webm: "video/webm", mov: "video/quicktime", avi: "video/x-msvideo", mpeg: "video/mpeg", mpg: "video/mpeg", "3gp": "video/3gpp" };

export async function POST(request: NextRequest) {
  if (Number(request.headers.get("content-length") || 0) > 4.4 * 1024 * 1024) {
    return NextResponse.json({ error: "داواکاریی ڤیدیۆ زۆر گەورەیە؛ فایلێکی کەمتر لە ٤MB هەڵبژێرە." }, { status: 413 });
  }

  const user = await getAuthenticatedUser(request);
  if (!user) return NextResponse.json({ error: "تکایە بچۆ ژوورەوە." }, { status: 401 });
  const rate = checkRateLimit(request, "video", 3, 60_000, user.id);
  if (!rate.allowed) return NextResponse.json({ error: "داواکاریی ڤیدیۆ زۆرە؛ کەمێک چاوەڕێ بکە." }, { status: 429 });

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return NextResponse.json({ error: "GEMINI_API_KEY دانەنراوە." }, { status: 503 });

  let form: FormData;
  try { form = await request.formData(); } catch { return NextResponse.json({ error: "فایلی ڤیدیۆ نەخوێندرایەوە." }, { status: 400 }); }
  const file = form.get("video");
  const target = form.get("target") === "translation" ? "translation" : "transcript";
  if (!(file instanceof File)) return NextResponse.json({ error: "تکایە فایلێکی ڤیدیۆ هەڵبژێرە." }, { status: 400 });
  const extension = file.name.toLowerCase().split(".").pop() || "";
  const mimeType = mimeByExtension[extension];
  if (!mimeType || (file.type && file.type !== mimeType)) return NextResponse.json({ error: "فۆرماتی ڤیدیۆ پشتگیری ناکرێت. MP4، WebM، MOV، AVI یان 3GP بەکاربهێنە." }, { status: 415 });
  if (file.size < 1 || file.size > 4 * 1024 * 1024) return NextResponse.json({ error: "قەبارەی ڤیدیۆ دەبێت لە ٤MB کەمتر بێت." }, { status: 413 });

  try {
    const bytes = Buffer.from(await file.arrayBuffer());
    const prompt = target === "translation"
      ? "لە ڤیدیۆکەدا هەموو قسە و دەنگە گرنگەکان دەربهێنە، transcript ـێکی کاتی (timestamps) دروست بکە و بە کوردیی سۆرانی وەریبگێڕە. دەرئەنجام بە فۆرماتی SRT بنووسە. کاتەکان تا ئەو جێیەی دەتوانیت ورد بن."
      : "قسە و گفتوگۆی ڤیدیۆکە بە زمانی ئەسڵی دەربهێنە. transcript ـێکی پاک و ڕێکخراو بە timestamp ـی نزیک بنووسە. هیچ وشەیەک مەخەڵقێنە؛ ئەگەر بەشێک ڕوون نییە [ناڕوون] بنووسە.";
    const upstream = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        model: process.env.GEMINI_MODEL || "gemini-3.8-flash",
        input: [
          { type: "text", text: prompt },
          { type: "video", data: bytes.toString("base64"), mime_type: mimeType }
        ],
        store: false,
        generation_config: { thinking_level: "low", max_output_tokens: 6000 }
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(50_000)
    });
    const data = await upstream.json().catch(() => ({}));
    if (!upstream.ok) return NextResponse.json({ error: data?.error?.message || "Gemini نەتوانی ڤیدیۆکە شیکاتەوە." }, { status: 502 });
    const output = Array.isArray(data?.steps) ? data.steps
      .filter((step: { type?: string }) => step.type === "model_output")
      .flatMap((step: { content?: Array<{ type?: string; text?: string }> }) => (step.content || []).filter(part => part.type === "text").map(part => part.text || ""))
      .join("\n").trim() : "";
    if (!output) return NextResponse.json({ error: "Gemini transcript ـێکی بەتاڵی گەڕاندەوە." }, { status: 502 });
    return NextResponse.json({ ok: true, filename: file.name, output, target });
  } catch (error) {
    const timeout = error instanceof Error && error.name === "TimeoutError";
    return NextResponse.json({ error: timeout ? "شیکردنەوەی ڤیدیۆ کاتی زۆری برد. ڤیدیۆیەکی کورتتر تاقی بکەرەوە." : "هەڵەیەک لە شیکردنەوەی ڤیدیۆ ڕوویدا." }, { status: timeout ? 504 : 500 });
  }
}
