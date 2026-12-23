import { NextRequest, NextResponse } from "next/server";
import { proxyPlatformApi } from "../session";

export function GET() {
  return proxyPlatformApi("/api/v1/platform/tenants", "GET");
}

export async function POST(request: NextRequest) {
  if (request.headers.get("origin") !== request.nextUrl.origin) {
    return NextResponse.json({ message: "Invalid request." }, { status: 403 });
  }
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    return NextResponse.json({ message: "Invalid request." }, { status: 400 });
  }
  try {
    const raw = await request.text();
    if (raw.length > 8192) throw new Error("Request too large");
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid body");
    return proxyPlatformApi("/api/v1/platform/tenants", "POST", value as Record<string, unknown>);
  } catch {
    return NextResponse.json({ message: "Invalid request." }, { status: 400 });
  }
}
