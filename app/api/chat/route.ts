import { NextRequest, NextResponse } from "next/server";
import { getAgent } from "@/lib/agents";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "کلیلی Gemini دانەنراوە. لە Vercel یان .env.local زیادیکە." },
      { status: 503 }
    );
  }

  try {
    const body = await request.json();
    const message = typeof body.message === "string" ? body.message.trim() : "";
    const agent = getAgent(body.agentId);

    if (!message || message.length > 4000) {
      return NextResponse.json(
        { error: "تکایە پرسیارێکی دروست بنووسە (تا ٤٠٠٠ پیت)." },
        { status: 400 }
      );
    }

    const model = process.env.GEMINI_MODEL || "gemini-3.8-flash";
    const systemInstruction = `تۆ ${agent.name} ـی Kurdish AI Office ULTRA یت. هەمیشە بە کوردیی سۆرانیی ڕوون و بەسوود وەڵام بدەرەوە. ${agent.system} لە هەموو بارودۆخێکدا ڕاستگۆ بە؛ کارێکی دەرەکی یان داتای زیندوو بەبێ سەرچاوەی پشتڕاستکراو بانگەشە مەکە.`;

    const upstream = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey
      },
      body: JSON.stringify({
        model,
        system_instruction: systemInstruction,
        input: message,
        store: false,
        generation_config: {
          thinking_level: "low",
          max_output_tokens: 1200
        }
      }),
      cache: "no-store"
    });

    const data = await upstream.json();
    if (!upstream.ok) {
      return NextResponse.json(
        { error: data?.error?.message || "Gemini Interactions API هەڵەیەکی گەڕاندەوە." },
        { status: upstream.status }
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

    return NextResponse.json({
      answer,
      agentId: agent.id,
      agentName: agent.name,
      model
    });
  } catch {
    return NextResponse.json(
      { error: "پەیوەندی بە Gemini سەرکەوتوو نەبوو." },
      { status: 500 }
    );
  }
}
