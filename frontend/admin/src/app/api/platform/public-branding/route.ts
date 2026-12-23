import { NextResponse } from "next/server";

const apiBase = process.env.CRMS_API_INTERNAL_URL ?? "http://127.0.0.1:4000";

/** Display-only sign-in branding. Falls back to an empty object so the sign-in screen keeps its defaults. */
export async function GET() {
  try {
    const response = await fetch(`${apiBase}/api/v1/platform/public-branding`, {
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return NextResponse.json({}, { headers: { "Cache-Control": "no-store" } });
    return NextResponse.json(await response.json(), { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({}, { headers: { "Cache-Control": "no-store" } });
  }
}
