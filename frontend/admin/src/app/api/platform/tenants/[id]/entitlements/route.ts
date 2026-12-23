import { NextRequest, NextResponse } from "next/server";
import { companyRouteId } from "../../../../../../features/platform/tenant-route";
import { proxyPlatformApi } from "../../../session";

export async function GET(_request: unknown, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const companyId = companyRouteId(id);
  if (!companyId) {
    return NextResponse.json({ message: "Enter a valid company record." }, { status: 400 });
  }
  return proxyPlatformApi(`/api/v1/platform/tenants/${companyId}/entitlements`, "GET");
}

export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  if (request.headers.get("origin") !== request.nextUrl.origin) {
    return NextResponse.json({ message: "Invalid request." }, { status: 403 });
  }
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    return NextResponse.json({ message: "Invalid request." }, { status: 400 });
  }
  const { id } = await context.params;
  const companyId = companyRouteId(id);
  if (!companyId) {
    return NextResponse.json({ message: "Enter a valid company record." }, { status: 400 });
  }
  try {
    const raw = await request.text();
    if (raw.length > 8192) throw new Error("Request too large");
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid body");
    return proxyPlatformApi(
      `/api/v1/platform/tenants/${companyId}/entitlements`,
      "PATCH",
      value as Record<string, unknown>,
    );
  } catch {
    return NextResponse.json({ message: "Invalid request." }, { status: 400 });
  }
}
