import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const geminiConfigured = Boolean(process.env.GEMINI_API_KEY);
  const services = {
    gemini: geminiConfigured,
    kurdishTts: Boolean(process.env.KURDISH_TTS_API_KEY),
    supabase: Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY),
    newsFeed: geminiConfigured,
    marketFeed: true,
    socialOAuth: Boolean(process.env.UPLOAD_POST_API_KEY && process.env.UPLOAD_POST_PROFILE && process.env.SOCIAL_ADMIN_USER_ID),
    // Video transcription uses the same Gemini API key; there is no separate VIDEO_TRANSCRIPTION_API_KEY.
    videoTranscription: geminiConfigured
  };

  const coreReady = services.gemini;

  return NextResponse.json({
    app: "Kurdish AI Office ULTRA",
    status: coreReady ? "configured" : "needs_configuration",
    coreReady,
    ttsConfigured: services.kurdishTts,
    checkedAt: new Date().toISOString(),
    services,
    note: "Only configuration presence is checked. Provider credentials, account connections and live integrations are not tested by this endpoint."
  }, {
    headers: { "Cache-Control": "no-store" }
  });
}
