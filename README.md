# Kurdish AI Office ULTRA

**Mobile-first AI workspace in Sorani Kurdish.**

A new project built for a practical, low-cost Kurdish AI office. The first milestone includes a responsive dashboard, configurable specialist agents, a Gemini chat API route, and a secure server-side KurdishTTS integration.

## Stack
- Next.js App Router + TypeScript
- Responsive RTL Sorani Kurdish interface
- Gemini 3.8 Flash through Google's Interactions API (server-side)
- KurdishTTS API (server-side; API key never exposed to the browser)
- Deployable to Vercel free tier (usage and provider limits apply)

## Run locally
1. Install Node.js 22+.
2. Run `npm install`.
3. Copy `.env.example` to `.env.local` and add keys if available.
4. Run `npm run dev`, then open http://localhost:3000.

## Environment variables
- `GEMINI_API_KEY`: optional, enables AI chat.
- `GEMINI_MODEL`: optional; defaults to `gemini-3.8-flash`.
- `KURDISH_TTS_API_KEY`: optional TTS key from KurdishTTS Settings → API.
- `KURDISH_TTS_SPEAKER_ID`: optional; defaults to `sorani_85`.
- `KURDISH_TTS_MODEL_VERSION`: optional; defaults to `v3`.
- `NEXT_PUBLIC_SUPABASE_URL`: Supabase project URL.
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: browser-safe Supabase publishable key. Never use a secret/service-role key here.

Never put provider API keys in `NEXT_PUBLIC_*` variables or client-side code.

## Gemini Interactions API
The server route `POST /api/chat` requires a valid signed-in Supabase access token and applies a best-effort per-account rate limit (8 requests/minute per running server instance). It calls `https://generativelanguage.googleapis.com/v1beta/interactions` using the configured `GEMINI_MODEL` (default: `gemini-3.8-flash`). It passes the selected specialist's system instruction, uses a low thinking level for responsive chat, and sets `store: false` because this route currently handles each request as a standalone turn. The response text is extracted from the Interaction's `model_output` steps.

The legacy `gemini-2.5-flash` / `generateContent` configuration has been replaced. Google recommends the Interactions API for new Gemini integrations.

## KurdishTTS
The server route `POST /api/tts` requires a valid signed-in Supabase access token, applies a best-effort per-account rate limit (5 requests/minute per running server instance), accepts `{ "text": "..." }` and proxies the request to KurdishTTS. The route keeps the API key on the server and enforces request/audio size and timeout limits. Free-tier request limits and usage terms apply. See the [API reference](https://www.kurdishtts.com/docs/api).

## Current milestone

The dashboard now lists 12 specialist roles. Their on/off switches are saved locally in the browser; this is not yet a shared account setting and does not mean each specialist has a separate backend workflow. Gemini chat and the initial KurdishTTS proxy have server routes, and both require valid provider keys and live API verification.

- [x] Sorani RTL mobile dashboard
- [x] 12 specialist agents in the workspace
- [x] Agent enable/disable preferences saved in the current browser (localStorage)
- [x] Gemini 3.8 Flash chat through the Interactions API
- [x] KurdishTTS server-side speech route
- [x] GitHub Actions build check
- [x] Supabase email/password authentication and per-user conversation persistence (RLS schema)
- [ ] Live market/news data sources with attribution and timestamps
- [ ] Voice input streaming and video subtitle workflow
- [ ] Social network OAuth integrations and publishing permissions

Features not yet connected are clearly marked as planned; the dashboard does not fabricate live prices, news, or connected social accounts.

## Current integration notes

- The dashboard can select a specialist agent; chat requests include that agent ID and Gemini receives its role-specific instructions.
- `GET /api/health` reports configuration presence only. It does not validate provider credentials or prove that a third-party service is reachable.
- Chat and TTS APIs verify the Supabase access token against Supabase Auth before using provider keys. A user must sign in before making billable AI/TTS requests.
- The in-memory rate limiter is best-effort per server instance, not a global Vercel quota. Use a shared Redis/Upstash limiter for hard cross-instance enforcement.
- Configure `GEMINI_API_KEY` and `KURDISH_TTS_API_KEY` in Vercel Project Settings → Environment Variables. Never expose either key with a `NEXT_PUBLIC_` prefix.
- Supabase schema is prepared in `supabase/schema.sql`, but it has not been applied. The Supabase schema enables row-level security and owner-only policies for profiles, conversations, messages, agent preferences, tasks and documents. The browser uses only the publishable key. Use only the publishable key in browser code; never expose a Supabase secret/service-role key.
- News feeds, live gold/currency prices, video transcription, scheduled automation, document file generation and social publishing still need their respective providers, storage/auth wiring and permission flows.
