import { NextRequest, NextResponse } from "next/server";
import { proxyPlatformApi } from "../../session";

const sectionKeys = new Set(["profile", "branding", "invoice_rules", "billing_policy", "usage_thresholds"]);

export async function PATCH(request: NextRequest, context: { params: Promise<{ key: string }> }) {
  const { key } = await context.params;
  if (!sectionKeys.has(key)) {
    return NextResponse.json({ message: "Settings section was not found." }, { status: 404 });
  }
  if (request.headers.get("origin") !== request.nextUrl.origin) {
    return NextResponse.json({ message: "Invalid request." }, { status: 403 });
  }
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    return NextResponse.json({ message: "Invalid request." }, { status: 400 });
  }
  try {
    const raw = await request.text();
    if (raw.length > 800000) throw new Error("Request too large");
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid body");
    return proxyPlatformApi(`/api/v1/platform/setting-sections/${key}`, "PATCH", value as Record<string, unknown>);
  } catch {
    return NextResponse.json({ message: "Invalid request." }, { status: 400 });
  }
}
