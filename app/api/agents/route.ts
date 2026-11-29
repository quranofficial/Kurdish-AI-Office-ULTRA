import { NextResponse } from "next/server";
import { agentCatalog } from "@/lib/agents";

export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json({
    agents: agentCatalog.map(({ id, name, role, description }) => ({ id, name, role, description }))
  }, {
    headers: { "Cache-Control": "public, max-age=300, stale-while-revalidate=600" }
  });
}
