import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const services = {
    gemini: Boolean(process.env.GEMINI_API_KEY),
    kurdishTts: Boolean(process.env.KURDISH_TTS_API_KEY),
    supabase: Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY),
    newsFeed: Boolean(process.env.NEWS_API_URL),
    marketFeed: Boolean(process.env.MARKET_API_URL),
    socialOAuth: Boolean(process.env.SOCIAL_OAUTH_CLIENT_ID && process.env.SOCIAL_OAUTH_CLIENT_SECRET),
    videoTranscription: Boolean(process.env.VIDEO_TRANSCRIPTION_API_KEY)
  };

  const coreReady = services.gemini;

  return NextResponse.json({
    app: "Kurdish AI Office ULTRA",
    status: coreReady ? "configured" : "needs_configuration",
    coreReady,
    ttsConfigured: services.kurdishTts,
    checkedAt: new Date().toISOString(),
    services,
    note: "Only configuration presence is checked. Provider credentials and live integrations are not tested by this endpoint."
  }, {
    headers: { "Cache-Control": "no-store" }
  });
}
