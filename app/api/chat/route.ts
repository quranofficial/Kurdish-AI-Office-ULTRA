import { NextRequest, NextResponse } from "next/server";
import { agentCatalog, getAgent } from "@/lib/agents";
import { checkRateLimit } from "@/lib/rate-limit";
import { getAuthenticatedUser } from "@/lib/server-auth";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  if (Number(request.headers.get("content-length") || 0) > 16_384) {
    return NextResponse.json({ error: "داواکارییەکە زۆر گەورەیە." }, { status: 413 });
  }

  const user = await getAuthenticatedUser(request);
  if (!user) {
    return NextResponse.json({ error: "بۆ بەکارهێنانی یاریدەدەری AI تکایە بچۆ ژوورەوە." }, { status: 401 });
  }

  const rate = checkRateLimit(request, "chat", 8, 60_000, user.id);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "ژمارەی داواکارییەکان زۆرە. تکایە چاوەڕێی چەند چرکەیەک بکە." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfter) } }
    );
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "کلیلی Gemini دانەنراوە. لە Vercel یان .env.local زیادیکە." },
      { status: 503 }
    );
  }

  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "فۆرماتی داواکاری دروست نییە." }, { status: 400 });
    }

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ error: "ناوەڕۆکی داواکاری دروست نییە." }, { status: 400 });
    }

    const payload = body as { message?: unknown; agentId?: unknown };
    const message = typeof payload.message === "string" ? payload.message.trim() : "";
    if (typeof payload.agentId !== "string" || !agentCatalog.some((item) => item.id === payload.agentId)) {
      return NextResponse.json({ error: "ئەجێنتی هەڵبژێردراو نەناسراوە." }, { status: 400 });
    }
    const agent = getAgent(payload.agentId);

    if (!message || message.length > 4000) {
      return NextResponse.json(
        { error: "تکایە پرسیارێکی دروست بنووسە (تا ٤٠٠٠ پیت)." },
        { status: 400 }
      );
    }

    const primaryModel = process.env.GEMINI_MODEL || "gemini-3.8-flash";
    const fallbackModel = process.env.GEMINI_FALLBACK_MODEL || "gemini-3.5-flash-lite";
    const systemInstruction = `تۆ تەنها ${agent.name} ـی Kurdish AI Office ULTRA یت. ناسنامە و ئەرکی ئەم ئەجێنتە مەگۆڕە و خۆت بە هیچ ئەجێنتێکی تر مەناسێنە. ئەگەر پرسیارەکە لە دەرەوەی ئەرکی تایبەتی تۆ بوو، ڕاستگۆیانە ڕوونی بکەرەوە. هەمیشە بە کوردیی سۆرانیی ڕوون و بەسوود وەڵام بدەرەوە. ${agent.system} لە هەموو بارودۆخێکدا ڕاستگۆ بە؛ کارێکی دەرەکی یان داتای زیندوو بەبێ سەرچاوەی پشتڕاستکراو بانگەشە مەکە.`;

    const requestModel = async (modelName: string) => {
      let lastResponse: Response | null = null;
      let lastData: any = null;
      let networkError = "";

      // Bound every provider request so a stalled connection cannot hold the Vercel function open.
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const response = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-goog-api-key": apiKey
            },
            body: JSON.stringify({
              model: modelName,
              system_instruction: systemInstruction,
              input: message,
              store: false,
              ...(agent.id === "news" || agent.id === "gold" ? { tools: [{ type: "google_search" }] } : {}),
              generation_config: {
                thinking_level: "low",
                max_output_tokens: 2500
              }
            }),
            cache: "no-store",
            signal: AbortSignal.timeout(20000)
          });

          const data = await response.json().catch(() => ({}));
          lastResponse = response;
          lastData = data;
          networkError = "";
          if (response.ok || ![429, 500, 502, 503, 504].includes(response.status) || attempt === 1) {
            break;
          }
        } catch (error) {
          networkError = error instanceof Error && error.name === "TimeoutError"
            ? "Gemini وەڵامی لە کاتی دیاریکراودا نەدا."
            : "پەیوەندی سێرڤەری ئۆفیس بە Gemini پچڕا.";
          if (attempt === 1) break;
        }

        await new Promise((resolve) => setTimeout(resolve, 800));
      }

      return { response: lastResponse, data: lastData, networkError };
    };

    let usedModel = primaryModel;
    let result = await requestModel(primaryModel);

    // If Gemini is overloaded or the connection times out, try the lighter fallback model.
    if (
      (!result.response || [429, 500, 502, 503, 504].includes(result.response.status)) &&
      fallbackModel !== primaryModel
    ) {
      usedModel = fallbackModel;
      result = await requestModel(fallbackModel);
    }

    const upstream = result.response;
    const data = result.data;
    if (!upstream) {
      return NextResponse.json(
        { error: result.networkError || "پەیوەندی بە Gemini سەرکەوتوو نەبوو. تکایە دووبارە هەوڵ بدەرەوە." },
        { status: 503 }
      );
    }
    if (!upstream.ok) {
      const providerMessage = data?.error?.message || "";
      const overloaded = [429, 500, 502, 503, 504].includes(upstream.status);
      return NextResponse.json(
        {
          error: overloaded
            ? "سێرڤەری Gemini زۆر قەرەباڵغە. تکایە دوای چەند چرکەیەک دووبارە هەوڵ بدەرەوە."
            : providerMessage || "Gemini Interactions API هەڵەیەکی گەڕاندەوە."
        },
        { status: overloaded ? 503 : upstream.status }
      );
    }

    const answer = Array.isArray(data?.steps)
      ? data.steps
          .filter((step: { type?: string }) => step.type === "model_output")
          .flatMap((step: { content?: Array<{ type?: string; text?: string }> }) =>
            (step.content || [])
              .filter((part) => part.type === "text")
              .map((part) => part.text || "")
          )
          .join("\n")
          .trim()
      : "";

    if (!answer) {
      return NextResponse.json(
        { error: "وەڵامێکی بەتاڵ لە Gemini وەرگیرا." },
        { status: 502 }
      );
    }

    const citations: { title: string; url: string }[] = Array.isArray(data?.steps)
      ? data.steps
          .filter((step: { type?: string }) => step.type === "model_output")
          .flatMap((step: { content?: Array<{ annotations?: Array<{ type?: string; title?: string; url?: string }> }> }) =>
            (step.content || []).flatMap(part => (part.annotations || [])
              .filter(annotation => annotation.type === "url_citation" && typeof annotation.url === "string")
              .map(annotation => ({ title: annotation.title || "سەرچاوە", url: annotation.url! })))
          )
      : [];
    const uniqueCitations = Array.from(new Map<string, { title: string; url: string }>(citations.map(item => [item.url, item])).values()).slice(0, 8);
    const answerWithSources = uniqueCitations.length
      ? answer + "\\n\\nسەرچاوەکان:\\n" + uniqueCitations.map((item: { title: string; url: string }) => "- " + item.title + ": " + item.url).join("\\n")
      : answer;

    return NextResponse.json({
      answer: answerWithSources,
      sources: uniqueCitations,
      agentId: agent.id,
      agentName: agent.name,
      model: usedModel
    });
  } catch {
    return NextResponse.json(
      { error: "پەیوەندی بە Gemini سەرکەوتوو نەبوو." },
      { status: 500 }
    );
  }
}
